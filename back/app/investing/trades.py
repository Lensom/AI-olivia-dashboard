"""Trades: the buy and sell log (Operations → Trades), its yearly summary in USD, and importing a broker's trade
export with each fee converted at the trade date's rate."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Annotated, Any
from collections.abc import Callable
import re

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from psycopg import Connection
from psycopg.types.json import Json

from app.auth.router import Db, get_current_user, get_conn
from app.auth.schemas import UserResponse
from app.versioning import BaseVersion, check_base_version
from app.investing.schemas import (
    InvestingActivitiesResponse,
    InvestingActivitiesUpdateRequest,
    InvestingActivityYearSummary,
    InvestingActivitiesImportResponse,
    InvestingActivityImportRow,
)
from app.investing.common import (
    _import_number,
    _import_ticker,
    _live,
    _parse_date,
    _parse_num,
    _read_import_table,
    get_broker_source,
)
from app.investing.market import _QUOTE_WORKERS, _fetch_finviz_profile, _fetch_fx_rate_to_usd

router = APIRouter()


def _enrich_activities_with_usd(rows: list[dict]) -> list[dict]:
    enriched: list[dict] = []
    for row in rows:
        raw_type = str(row.get("type", "")).strip().lower()
        kind = "sell" if raw_type in {"sell", "sale", "sold"} else "buy"
        count = _parse_num(str(row.get("count", "0")))
        legacy_buy_price = str(row.get("buyPrice", "0"))
        legacy_sell_price = str(row.get("sellPrice", "0"))
        price_value = _parse_num(str(row.get("price", "")))
        if price_value <= 0:
            fallback_price = legacy_sell_price if kind == "sell" else legacy_buy_price
            price_value = _parse_num(fallback_price)

        amount_value = _parse_num(str(row.get("amount", "")))
        amount = amount_value if amount_value > 0 else (count * price_value)

        gains_value = _parse_num(str(row.get("gains_losses", "")))
        if gains_value == 0:
            gains_value = _parse_num(str(row.get("result", "0")))
        gains_losses = gains_value
        commission = _parse_num(str(row.get("commission", "0")))
        currency = str(row.get("currency", "USD")).strip().upper() or "USD"
        trade_date = str(row.get("date", "")).strip()
        fx = _fetch_fx_rate_to_usd(currency, trade_date) or (1.0 if currency == "USD" else 0.0)
        amount_usd = amount * fx
        gains_losses_usd = gains_losses * fx
        commission_usd = commission * fx
        enriched.append(
            {
                **row,
                "type": kind,
                "count": int(count) if float(count).is_integer() else count,
                "price": f"{price_value:.6f}".rstrip("0").rstrip(".") if price_value else "0",
                "amount": f"{amount:.6f}".rstrip("0").rstrip(".") if amount else "0",
                "gains_losses": f"{gains_losses:.6f}".rstrip("0").rstrip(".") if gains_losses else "0",
                "currency": currency,
                "amount_usd": f"{amount_usd:.2f}",
                "gains_losses_usd": f"{gains_losses_usd:.2f}",
                "commission_usd": f"{commission_usd:.2f}",
                "fx_rate_to_usd": f"{fx:.6f}",
            }
        )
    return enriched


def _calc_activity_yearly_summary(rows: list[dict]) -> list[InvestingActivityYearSummary]:
    by_year: dict[str, dict[str, float]] = {}
    for row in rows:
        date = str(row.get("date", "")).strip()
        dt = _parse_date(date)
        year = str(dt.year) if dt != datetime.min else (date[-4:] if len(date) >= 4 else "Unknown")
        if year not in by_year:
            by_year[year] = {
                "purchases_amount": 0.0,
                "purchases_commission": 0.0,
                "sales_amount": 0.0,
                "sales_pnl": 0.0,
                "sales_commission": 0.0,
            }
        amount = _parse_num(str(row.get("amount_usd", row.get("amount", "0"))))
        gains_losses = _parse_num(str(row.get("gains_losses_usd", row.get("gains_losses", "0"))))
        commission = _parse_num(str(row.get("commission_usd", row.get("commission", "0"))))
        kind = str(row.get("type", "")).strip().lower()
        if kind == "sell":
            by_year[year]["sales_amount"] += amount
            by_year[year]["sales_pnl"] += gains_losses
            by_year[year]["sales_commission"] += commission
        else:
            by_year[year]["purchases_amount"] += amount
            by_year[year]["purchases_commission"] += commission

    summary: list[InvestingActivityYearSummary] = []
    for year in sorted(by_year.keys()):
        agg = by_year[year]
        net = (
            agg["sales_amount"]
            - agg["purchases_amount"]
            - agg["sales_commission"]
            - agg["purchases_commission"]
            + agg["sales_pnl"]
        )
        summary.append(
            InvestingActivityYearSummary(
                year=year,
                purchases_amount=f"{agg['purchases_amount']:.2f}",
                purchases_commission=f"{agg['purchases_commission']:.2f}",
                sales_amount=f"{agg['sales_amount']:.2f}",
                sales_pnl=f"{agg['sales_pnl']:.2f}",
                sales_commission=f"{agg['sales_commission']:.2f}",
                net_cash_flow=f"{net:.2f}",
            )
        )
    return summary


# Broker trade export columns (case-insensitive) → field. Order# is ignored.
_TRADE_IMPORT_COLUMNS = {
    "trade#": "trade_id",
    "time": "time",
    "ticker": "ticker",
    "direction": "direction",
    "price": "price",
    "quantity": "quantity",
    "amount": "amount",
    "fee": "fee",
    "profit": "profit",
}


_TRADE_REQUIRED = ("trade_id", "time", "ticker", "direction", "price", "quantity")


_CURRENCY_SYMBOLS = {"$": "USD", "€": "EUR", "₽": "RUB", "£": "GBP", "¥": "JPY"}


def _import_money(value: object) -> tuple[float | None, str | None]:
    """"€1.72" → (1.72, "EUR"); "$-0.05" → (-0.05, "USD"); 0.2 → (0.2, None)."""
    if isinstance(value, (int, float)):
        return float(value), None
    raw = str(value or "").strip()
    currency = next((code for sym, code in _CURRENCY_SYMBOLS.items() if sym in raw), None)
    code = re.search(r"\b(USD|EUR|RUB|RUR|GBP)\b", raw.upper())
    if currency is None and code:
        currency = "RUB" if code.group(1) == "RUR" else code.group(1)
    return _import_number(re.sub(r"[^0-9.,\-]", "", raw)), currency


def _import_trade_date(value: object) -> str | None:
    """Cell (datetime or "21.07.2021 20:31:12" / "2021-07-21 …") → "21.07.2021"."""
    if isinstance(value, datetime):
        return value.strftime("%d.%m.%Y")
    raw = str(value or "").strip()
    m = re.match(r"(\d{1,2})[./-](\d{1,2})[./-](\d{4})", raw)
    if m:
        return f"{int(m.group(1)):02d}.{int(m.group(2)):02d}.{m.group(3)}"
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", raw)
    if m:
        return f"{m.group(3)}.{m.group(2)}.{m.group(1)}"
    return None


def _to_trade_currency(amount: float, from_ccy: str | None, trade_ccy: str, date: str) -> float:
    """Convert a fee/profit reported in another currency into the trade's currency on the trade date."""
    if not amount or not from_ccy or from_ccy == trade_ccy:
        return amount
    src = _fetch_fx_rate_to_usd(from_ccy, date)
    dst = _fetch_fx_rate_to_usd(trade_ccy, date)
    return amount * src / dst if src and dst else amount


@router.post("/activities/import", response_model=InvestingActivitiesImportResponse)
async def import_activities(
    user: Annotated[UserResponse, Depends(get_current_user)],
    file: UploadFile = File(...),
):
    """Parse a broker trade export. Nothing is persisted: the client de-duplicates, merges and saves via PUT."""
    filename = (file.filename or "").lower()
    if not filename.endswith((".xlsx", ".xlsm", ".csv")):
        raise HTTPException(status_code=400, detail="Upload an .xlsx or .csv file.")
    table = _read_import_table(filename, await file.read())

    header_idx = next(
        (i for i, r in enumerate(table) if any(str(c or "").strip().lower() == "trade#" for c in r)),
        None,
    )
    if header_idx is None:
        raise HTTPException(status_code=400, detail="No header row with a 'Trade#' column found.")
    columns: dict[str, int] = {}
    for i, cell in enumerate(table[header_idx]):
        key = _TRADE_IMPORT_COLUMNS.get(str(cell or "").strip().lower())
        if key and key not in columns:
            columns[key] = i
    missing = [label for label, key in _TRADE_IMPORT_COLUMNS.items() if key in _TRADE_REQUIRED and key not in columns]
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing columns: {', '.join(missing)}.")

    rows: list[InvestingActivityImportRow] = []
    skipped_fx = 0
    invalid: list[str] = []
    for n, r in enumerate(table[header_idx + 1 :], start=header_idx + 2):
        cell = lambda key: r[columns[key]] if key in columns and columns[key] < len(r) else None  # noqa: E731
        raw_ticker = str(cell("ticker") or "").strip().upper()
        if not raw_ticker and not cell("trade_id"):
            continue  # blank line
        if "/" in raw_ticker:
            skipped_fx += 1  # RUR/USD, EUR/USD: currency exchange, not a stock trade
            continue
        direction = str(cell("direction") or "").strip().lower()
        kind = "sell" if direction in {"sell", "sale", "sold", "продажа"} else "buy" if direction in {"buy", "покупка"} else None
        date = _import_trade_date(cell("time"))
        qty = _import_number(cell("quantity"))
        price, _ = _import_money(cell("price"))
        trade_id = str(cell("trade_id") or "").strip()
        if trade_id.endswith(".0"):
            trade_id = trade_id[:-2]  # numeric cell read as float
        problem = (
            "no ticker" if not raw_ticker
            else "unknown direction" if kind is None
            else "unreadable date" if date is None
            else "no quantity" if not qty
            else "no price" if price is None
            else "no Trade#" if not trade_id
            else None
        )
        if problem:
            invalid.append(f"row {n} ({raw_ticker or '?'}): {problem}")
            continue

        fee, fee_ccy = _import_money(cell("fee"))
        profit, profit_ccy = _import_money(cell("profit"))
        # .US listings trade in USD; otherwise the profit column's currency is the best hint (e.g. "₽0" for FXIP).
        currency = "USD" if raw_ticker.endswith(".US") else (profit_ccy or "USD")
        amount, _ = _import_money(cell("amount"))
        rows.append(
            InvestingActivityImportRow(
                trade_id=trade_id,
                type=kind,
                ticker=_import_ticker(raw_ticker),
                count=qty,
                price=price,
                currency=currency,
                amount=amount if amount else qty * price,
                commission=round(_to_trade_currency(fee or 0.0, fee_ccy, currency, date), 4),
                gains_losses=round(_to_trade_currency(profit or 0.0, profit_ccy, currency, date), 4) if kind == "sell" else 0.0,
                date=date,
            )
        )

    # Names/categories for tickers (the client prefers names already in the user's history).
    tickers = list(dict.fromkeys(r.ticker for r in rows))
    if tickers:
        with ThreadPoolExecutor(max_workers=_QUOTE_WORKERS) as pool:
            profiles = dict(zip(tickers, pool.map(_fetch_finviz_profile, tickers)))
        for r in rows:
            p = profiles.get(r.ticker)
            if p:
                r.name, r.category = p.name, p.industry
    return InvestingActivitiesImportResponse(rows=rows, skipped_fx=skipped_fx, skipped_invalid=invalid)


@router.get("/activities", response_model=InvestingActivitiesResponse)
def get_activities(
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
):
    with db() as conn:  # returned before the broker and the exchange rates are asked
        row = conn.execute(
            "SELECT activities, updated_at FROM investing_activities WHERE user_id = %s",
            (user.id,),
        ).fetchone()
    saved = row[0] if row and isinstance(row[0], list) else []
    # Names and categories you gave tickers before carry over to the broker's trades.
    known = {str(a.get("ticker", "")).upper(): (str(a.get("name", "")), str(a.get("category", ""))) for a in saved if isinstance(a, dict)}
    live = _live(source_for, user, lambda src: src.activities(known))
    if live is not None:
        enriched = _enrich_activities_with_usd(live)
        return InvestingActivitiesResponse(
            activities=enriched,
            yearly_summary=_calc_activity_yearly_summary(enriched),
            updated_at=datetime.now().isoformat(),
            source="freedom24",
        )
    if not row:
        return InvestingActivitiesResponse(activities=[], yearly_summary=[], updated_at=None)
    raw = row[0] if isinstance(row[0], list) else []
    try:
        enriched = _enrich_activities_with_usd(raw)
        summary = _calc_activity_yearly_summary(enriched)
    except Exception:
        # Fail-safe: never break Activities page due to malformed legacy rows.
        enriched = []
        summary = []
    return InvestingActivitiesResponse(activities=enriched, yearly_summary=summary, updated_at=str(row[1]))


@router.put("/activities", response_model=InvestingActivitiesResponse)
def update_activities(
    payload: InvestingActivitiesUpdateRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_activities", user.id, base_version)
    if source_for(user) is not None:
        # Trades come from the broker now; the hand-kept table is archived, not edited.
        raise HTTPException(status_code=409, detail="Trades come from Freedom24 and can't be edited here.")
    activities_json = [
        {
            k: v
            for k, v in a.model_dump().items()
            if k not in {"amount_usd", "gains_losses_usd", "commission_usd", "fx_rate_to_usd"}
        }
        for a in payload.activities
    ]
    for row in activities_json:
        raw_type = str(row.get("type", "")).strip().lower()
        row["type"] = "sell" if raw_type in {"sell", "sale", "sold"} else "buy"
    row = conn.execute(
        """
        INSERT INTO investing_activities(user_id, activities, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET activities = EXCLUDED.activities,
                      updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(activities_json)),
    ).fetchone()
    conn.commit()
    updated_at = str(row[0]) if row else None
    enriched = _enrich_activities_with_usd(activities_json)
    summary = _calc_activity_yearly_summary(enriched)
    return InvestingActivitiesResponse(activities=enriched, yearly_summary=summary, updated_at=updated_at)
