"""Everything outside the stock portfolio: the crypto workspace, net worth across accounts (Total), NBU exchange
rates, and the broker's cash, dividends and attention thresholds."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any
from collections.abc import Callable
import json
import re
import time
import uuid
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from fastapi import APIRouter, Depends, HTTPException
from psycopg import Connection
from psycopg.types.json import Json

from app.documents import keep_history
from app.auth.router import Db, get_current_user, get_conn
from app.auth.schemas import UserResponse
from app.versioning import BaseVersion, check_base_version
from app.investing import crypto as crypto_doc
from app.investing.schemas import (
    CryptoHolding,
    CryptoRefillRow,
    CryptoRules,
    InvestingCryptoImportRequest,
    InvestingCryptoImportResponse,
    InvestingCryptoResponse,
    InvestingCryptoUpdateRequest,
    InvestingRatesResponse,
    InvestingBrokerData,
    InvestingBrokerResponse,
    InvestingTotalData,
    InvestingTotalResponse,
    TotalExpenseYear,
)
from app.investing.common import _live, _parse_date, _parse_num, borrowed, get_broker_source
from app.investing.market import _fetch_fx_rate_to_usd

router = APIRouter()


_CRYPTO_DEFAULT_RULES: dict[str, str] = {
    "btc_percent": "70",
    "eth_percent": "30",
    "btc_note": "",
    "eth_note": "",
}


def _normalize_crypto_refill(raw: dict) -> dict:
    rid = str(raw.get("id", "")).strip()
    return {
        "id": rid if rid else str(uuid.uuid4()),
        "date": str(raw.get("date", "")).strip(),
        "uah": str(raw.get("uah", "")).strip(),
        "usd": str(raw.get("usd", "")).strip(),
    }


def _normalize_crypto_rules(raw: dict | None) -> dict[str, str]:
    base = dict(_CRYPTO_DEFAULT_RULES)
    if isinstance(raw, dict):
        for k in base:
            if k in raw and raw[k] is not None:
                base[k] = str(raw[k]).strip()[:500]
    return base


def _sort_crypto_refills(rows: list[dict]) -> list[dict]:
    return sorted(rows, key=lambda r: _parse_date(str(r.get("date", ""))))


def _crypto_response(data: dict, updated_at: str | None) -> InvestingCryptoResponse:
    trades = crypto_doc.trades_from_doc(data)
    refills_raw = data.get("refill_rows") if isinstance(data.get("refill_rows"), list) else []
    refills = _sort_crypto_refills([_normalize_crypto_refill(x) for x in refills_raw if isinstance(x, dict)])
    rules = _normalize_crypto_rules(data.get("rules") if isinstance(data.get("rules"), dict) else None)
    return InvestingCryptoResponse(
        holdings=[CryptoHolding(**h) for h in crypto_doc.holdings_from_trades(trades)],
        trades=trades,
        refill_rows=[CryptoRefillRow(**r) for r in refills],
        rules=CryptoRules(**rules),
        updated_at=updated_at,
    )


def _load_crypto(conn: Connection, user_id: int) -> tuple[dict, str | None]:
    row = conn.execute("SELECT data, updated_at FROM investing_crypto WHERE user_id = %s", (user_id,)).fetchone()
    if not row:
        return {}, None
    return (row[0] if isinstance(row[0], dict) else {}), str(row[1])


def _save_crypto(conn: Connection, user_id: int, data: dict) -> str | None:
    keep_history(conn, "investing_crypto", user_id)
    row = conn.execute(
        """
        INSERT INTO investing_crypto(user_id, data, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
        RETURNING updated_at
        """,
        (user_id, Json(data)),
    ).fetchone()
    conn.commit()
    return str(row[0]) if row else None


@router.get("/crypto", response_model=InvestingCryptoResponse)
def get_crypto(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    data, updated_at = _load_crypto(conn, user.id)
    return _crypto_response(data, updated_at)


@router.put("/crypto", response_model=InvestingCryptoResponse)
def update_crypto(
    payload: InvestingCryptoUpdateRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_crypto", user.id, base_version)
    data, _ = _load_crypto(conn, user.id)
    # Keys this endpoint doesn't write (the old purchase_rows / holdings) are kept as they were.
    data = data | {
        "trades": [t.model_dump() for t in crypto_doc.sort_trades([crypto_doc.normalize_trade(t) for t in payload.trades])],
        "refill_rows": _sort_crypto_refills([_normalize_crypto_refill(r.model_dump()) for r in payload.refill_rows]),
        "rules": _normalize_crypto_rules(payload.rules.model_dump()),
    }
    updated_at = _save_crypto(conn, user.id, data)
    return _crypto_response(data, updated_at)


@router.post("/crypto/import", response_model=InvestingCryptoImportResponse)
def import_crypto_orders(
    payload: InvestingCryptoImportRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    """Merges a Binance order history into the saved buys right away (see app/investing/crypto.py)."""
    try:
        imported, skipped = crypto_doc.parse_binance_orders(payload.csv)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    data, _ = _load_crypto(conn, user.id)
    trades, counts = crypto_doc.merge_imported(crypto_doc.trades_from_doc(data), imported)
    data = data | {"trades": [t.model_dump() for t in trades]}
    updated_at = _save_crypto(conn, user.id, data)
    return InvestingCryptoImportResponse(**_crypto_response(data, updated_at).model_dump(), **counts, skipped=skipped)


@router.get("/total", response_model=InvestingTotalResponse)
def get_total(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    row = conn.execute("SELECT data, updated_at FROM investing_total WHERE user_id = %s", (user.id,)).fetchone()
    if not row:
        return InvestingTotalResponse()
    data = InvestingTotalData(**(row[0] if isinstance(row[0], dict) else {}))
    return InvestingTotalResponse(**data.model_dump(), updated_at=str(row[1]))


@router.put("/total", response_model=InvestingTotalResponse)
def update_total(
    payload: InvestingTotalData,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_total", user.id, base_version)
    # One row per month (last one wins), oldest first.
    months = {m.month: m for m in payload.months if re.fullmatch(r"\d{4}-\d{2}", m.month)}
    payload.months = [months[k] for k in sorted(months)]
    if "expenses" in payload.model_fields_set:
        # One row per year (last one wins), oldest first.
        years = {e.year: e for e in payload.expenses}
        payload.expenses = [years[y] for y in sorted(years)]
    else:
        # A tab opened before "Spent by year" existed doesn't send it: keep what's saved instead of wiping it.
        saved = conn.execute("SELECT data->'expenses' FROM investing_total WHERE user_id = %s", (user.id,)).fetchone()
        payload.expenses = [TotalExpenseYear(**e) for e in (saved[0] if saved and isinstance(saved[0], list) else []) if isinstance(e, dict)]
    data = payload.model_dump()
    keep_history(conn, "investing_total", user.id)
    row = conn.execute(
        """
        INSERT INTO investing_total(user_id, data, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(data)),
    ).fetchone()
    conn.commit()
    return InvestingTotalResponse(**data, updated_at=str(row[0]) if row else None)


_RATES_CACHE_TTL_SECONDS = 3 * 60 * 60


_rates_cache: tuple[InvestingRatesResponse, float] | None = None


@router.get("/rates", response_model=InvestingRatesResponse)
def get_rates(user: Annotated[UserResponse, Depends(get_current_user)]):
    """Official National Bank of Ukraine rates, converted to USD per 1 unit of each currency."""
    _ = user.id
    global _rates_cache
    now = time.time()
    if _rates_cache and now - _rates_cache[1] < _RATES_CACHE_TTL_SECONDS:
        return _rates_cache[0]
    url = "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json"
    try:
        with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=10) as response:
            rows = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError):
        return _rates_cache[0] if _rates_cache else InvestingRatesResponse(to_usd={"USD": 1.0})
    uah_per = {str(r.get("cc", "")).upper(): float(r["rate"]) for r in rows if isinstance(r.get("rate"), (int, float)) and r["rate"] > 0}
    usd_uah = uah_per.get("USD")
    if not usd_uah:
        return InvestingRatesResponse(to_usd={"USD": 1.0})
    to_usd = {cc: rate / usd_uah for cc, rate in uah_per.items()}
    to_usd.update({"USD": 1.0, "UAH": 1.0 / usd_uah})
    res = InvestingRatesResponse(to_usd=to_usd, date=str(rows[0].get("exchangedate", "")) or None)
    _rates_cache = (res, now)
    return res


def _broker_response(data: InvestingBrokerData, updated_at: str | None) -> InvestingBrokerResponse:
    """Adds USD amounts to dividends, converted at the payment date's rate (cached per currency and day)."""
    for d in data.dividends:
        cur = (d.currency or "USD").strip().upper() or "USD"
        fx = _fetch_fx_rate_to_usd(cur, d.date) or (1.0 if cur == "USD" else 0.0)
        d.amount_usd = round(_parse_num(d.amount) * fx, 2)
        d.tax_usd = round(_parse_num(d.tax) * fx, 2)
    return InvestingBrokerResponse(**data.model_dump(), updated_at=updated_at)


@router.get("/broker", response_model=InvestingBrokerResponse)
def get_broker(
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
):
    with db() as conn:  # returned before the broker and the exchange rates are asked
        row = conn.execute("SELECT data, updated_at FROM investing_broker WHERE user_id = %s", (user.id,)).fetchone()
    saved = InvestingBrokerData(**(row[0] if row and isinstance(row[0], dict) else {}))
    # Cash and dividends from the broker; your attention rules stay in the database.
    live = _live(source_for, user, lambda src: (src.cash(), src.dividends()))
    if live is not None:
        cash, dividends = live
        data = InvestingBrokerData(cash=cash, dividends=dividends, rules=saved.rules)
        res = _broker_response(data, datetime.now().isoformat())
        res.source = "freedom24"
        return res
    if not row:
        return InvestingBrokerResponse()
    return _broker_response(saved, str(row[1]))


@router.put("/broker", response_model=InvestingBrokerResponse)
def update_broker(
    payload: InvestingBrokerData,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_broker", user.id, base_version)
    if source_for(user) is not None:
        # Cash and dividends come from the broker: save only your attention rules, keep the old rows untouched.
        conn.execute(
            """
            INSERT INTO investing_broker(user_id, data, updated_at)
            VALUES (%s, jsonb_build_object('rules', %s::jsonb), NOW())
            ON CONFLICT (user_id) DO UPDATE SET data = investing_broker.data || jsonb_build_object('rules', %s::jsonb), updated_at = NOW()
            """,
            (user.id, Json(payload.rules.model_dump()), Json(payload.rules.model_dump())),
        )
        conn.commit()
        return get_broker(user, borrowed(conn), source_for)
    data = payload.model_dump()
    for d in data["dividends"]:  # USD columns are derived, never stored
        d.pop("amount_usd", None)
        d.pop("tax_usd", None)
    row = conn.execute(
        """
        INSERT INTO investing_broker(user_id, data, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(data)),
    ).fetchone()
    conn.commit()
    return _broker_response(InvestingBrokerData(**data), str(row[0]) if row else None)
