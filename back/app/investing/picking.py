"""The Watchlist: buckets and stocks with buy zones; fundamentals are filled in from Finviz when it's read."""

from __future__ import annotations

from typing import Annotated, Any
from collections.abc import Callable

from fastapi import APIRouter, Depends
from psycopg import Connection
from psycopg.types.json import Json

from app.auth.router import get_current_user, get_conn
from app.auth.schemas import UserResponse
from app.versioning import BaseVersion, check_base_version
from app.investing.schemas import InvestingPickingResponse, InvestingPickingRow, InvestingPickingUpdateRequest
from app.investing.common import get_broker_source
from app.investing.market import (
    _COINGECKO_IDS,
    _fetch_coingecko_crypto_quotes,
    _fetch_market_prices,
    _quote_rows,
    _ticker_base_crypto,
)

router = APIRouter()


_PICKING_STORED_KEYS = (
    "id",
    "bucket",
    "name",
    "ticker",
    "industry",
    "pe",
    "eps",
    "beta",
    "div_yield",
    "strong_buy_until",
    "may_buy_until",
    "buy_right_now",
    "price_goal_1y",
    "price_goal_5y",
    "notes",
)


def _normalize_stored_picking_row(raw: dict) -> dict:
    d = {str(k): "" if v is None else str(v) for k, v in raw.items()}
    notes = str(d.get("notes") or "").strip()
    if not notes and d.get("reports"):
        notes = str(d.get("reports") or "").strip()
    d.pop("reports", None)
    d.pop("current_price", None)
    d.pop("day_change_pct", None)
    out = {k: "" for k in _PICKING_STORED_KEYS}
    for k in _PICKING_STORED_KEYS:
        if k == "notes":
            out[k] = notes
        else:
            out[k] = str(d.get(k) or "")
    if not str(out.get("bucket") or "").strip():
        out["bucket"] = "value_blue_chips"
    return out


def _pick_row_to_storage(row: InvestingPickingRow) -> dict:
    d = row.model_dump()
    return {k: str(d.get(k) or "") for k in _PICKING_STORED_KEYS}


def _enrich_picking_rows(rows: list[dict], src: Any = None) -> list[dict]:
    tickers = list(
        dict.fromkeys(
            str(r.get("ticker", "")).strip().upper() for r in rows if str(r.get("ticker", "")).strip()
        )
    )[:50]
    quotes = _quote_rows(tickers, src) if tickers else {}
    missing: list[str] = []
    for t in tickers:
        q = quotes.get(t)
        rm = q.get("regularMarketPrice") if q else None
        if not isinstance(rm, (int, float)) or float(rm) <= 0:
            missing.append(t)
    backup = _fetch_market_prices(missing) if missing else {}
    mapped_cg = [t for t in tickers if _COINGECKO_IDS.get(_ticker_base_crypto(t))]
    cg_prices_p, cg_day_p = _fetch_coingecko_crypto_quotes(mapped_cg) if mapped_cg else ({}, {})
    out: list[dict] = []
    for r in rows:
        row = dict(r)
        t = str(row.get("ticker", "")).strip().upper()
        q = quotes.get(t) if t else None
        price_val: float | None = None
        day_pct: float | None = None
        if q:
            rm = q.get("regularMarketPrice")
            if isinstance(rm, (int, float)) and float(rm) > 0:
                price_val = float(rm)
            ch = q.get("regularMarketChangePercent")
            if isinstance(ch, (int, float)):
                day_pct = float(ch)
        if price_val is None and t:
            b = backup.get(t)
            if isinstance(b, (int, float)) and float(b) > 0:
                price_val = float(b)
        if price_val is None and t:
            cp = cg_prices_p.get(t)
            if isinstance(cp, (int, float)) and float(cp) > 0:
                price_val = float(cp)
        if day_pct is None and t:
            cd = cg_day_p.get(t)
            if isinstance(cd, (int, float)):
                day_pct = float(cd)
        row["current_price"] = f"{price_val:.2f}" if price_val is not None else ""
        row["day_change_pct"] = f"{day_pct:.2f}%" if day_pct is not None else ""
        out.append(row)
    return out


@router.get("/picking", response_model=InvestingPickingResponse)
def get_picking(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
):
    row = conn.execute(
        "SELECT rows, updated_at FROM investing_picking WHERE user_id = %s",
        (user.id,),
    ).fetchone()
    if not row:
        return InvestingPickingResponse(rows=[], updated_at=None)
    raw = row[0] if isinstance(row[0], list) else []
    base = [_normalize_stored_picking_row(r) for r in raw if isinstance(r, dict)]
    enriched = _enrich_picking_rows(base, source_for(user))
    return InvestingPickingResponse(rows=[InvestingPickingRow(**e) for e in enriched], updated_at=str(row[1]))


@router.put("/picking", response_model=InvestingPickingResponse)
def update_picking(
    payload: InvestingPickingUpdateRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_picking", user.id, base_version)
    rows_json = [_pick_row_to_storage(r) for r in payload.rows]
    row = conn.execute(
        """
        INSERT INTO investing_picking(user_id, rows, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET rows = EXCLUDED.rows,
                      updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(rows_json)),
    ).fetchone()
    conn.commit()
    updated_at = str(row[0]) if row else None
    enriched = _enrich_picking_rows([dict(r) for r in rows_json], source_for(user))
    return InvestingPickingResponse(rows=[InvestingPickingRow(**e) for e in enriched], updated_at=updated_at)
