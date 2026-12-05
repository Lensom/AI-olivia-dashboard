"""Deposits and fees (Operations → Deposits & fees): refills, fees outside the broker, margin interest."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any
from collections.abc import Callable

from fastapi import APIRouter, Depends
from psycopg import Connection
from psycopg.types.json import Json

from app.auth.router import Db, get_current_user, get_conn
from app.auth.schemas import UserResponse
from app.versioning import BaseVersion, check_base_version
from app.investing.schemas import (
    ExternalFeeRow,
    BrokerInterestRow,
    InvestingRefillRow,
    InvestingRefillsResponse,
    InvestingRefillsUpdateRequest,
)
from app.investing.common import _live, _parse_date, _parse_num, borrowed, get_broker_source

router = APIRouter()


def _normalize_refill_row(raw: dict) -> dict:
    amt = raw.get("amount")
    if amt is None and raw.get("invest") is not None:
        amt = raw.get("invest")
    return {
        "id": str(raw.get("id", "")),
        "date": str(raw.get("date", "")),
        "amount": str(amt if amt is not None else ""),
        "commission": str(raw.get("commission", "")),
    }


def _external_total(rows: list[ExternalFeeRow], fallback: str) -> str:
    """Sum of the fees-outside-the-broker rows; the old single number when there are no rows yet."""
    if not rows:
        return fallback
    return f"{sum(_parse_num(r.amount) for r in rows):.2f}"


def _sort_refill_rows(rows: list[dict]) -> list[dict]:
    return sorted(rows, key=lambda r: _parse_date(str(r.get("date", ""))))


@router.get("/refills", response_model=InvestingRefillsResponse)
def get_refills(
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
):
    with db() as conn:  # returned before the broker is asked
        row = conn.execute(
            "SELECT rows, operating_expenses_usd, updated_at, external_fees_usd, external_fees FROM investing_refills WHERE user_id = %s",
            (user.id,),
        ).fetchone()
    fee_rows = [ExternalFeeRow(**r) for r in (row[4] if row and isinstance(row[4], list) else []) if isinstance(r, dict)]
    external = _external_total(fee_rows, str(row[3] if row and row[3] is not None else ""))
    live = _live(source_for, user, lambda src: (src.refills(), src.margin_interest_rows()))
    if live is not None:
        deposits, interest_rows = live
        interest = sum(float(r["amount"]) for r in interest_rows)
        return InvestingRefillsResponse(
            rows=[InvestingRefillRow(**r) for r in _sort_refill_rows(deposits)],
            operating_expenses_usd=str(row[1] if row and row[1] is not None else ""),  # still yours to set
            external_fees_usd=external,
            external_fees=fee_rows,
            broker_interest_usd=f"{interest:.2f}",
            broker_interest=[BrokerInterestRow(**r) for r in interest_rows],
            updated_at=datetime.now().isoformat(),
            source="freedom24",
        )
    if not row:
        return InvestingRefillsResponse(rows=[], operating_expenses_usd="", updated_at=None)
    raw_rows = row[0] if isinstance(row[0], list) else []
    opx = str(row[1] if row[1] is not None else "")
    normalized = [_normalize_refill_row(r) for r in raw_rows if isinstance(r, dict)]
    sorted_rows = _sort_refill_rows(normalized)
    return InvestingRefillsResponse(
        rows=[InvestingRefillRow(**r) for r in sorted_rows],
        operating_expenses_usd=opx,
        external_fees_usd=external,
        external_fees=fee_rows,
        updated_at=str(row[2]),
    )


@router.put("/refills", response_model=InvestingRefillsResponse)
def update_refills(
    payload: InvestingRefillsUpdateRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_refills", user.id, base_version)
    opx = str(payload.operating_expenses_usd or "").strip()[:64]
    fee_rows = [r.model_dump() for r in payload.external_fees]
    external = _external_total(payload.external_fees, str(payload.external_fees_usd or "").strip()[:64])
    if source_for(user) is not None:
        # Deposits come from the broker: only your two fee fields are saved; the old rows stay as they are.
        conn.execute(
            """
            INSERT INTO investing_refills(user_id, rows, operating_expenses_usd, external_fees_usd, external_fees, updated_at)
            VALUES (%s, '[]'::jsonb, %s, %s, %s, NOW())
            ON CONFLICT (user_id) DO UPDATE SET operating_expenses_usd = EXCLUDED.operating_expenses_usd,
                                                external_fees_usd = EXCLUDED.external_fees_usd,
                                                external_fees = EXCLUDED.external_fees, updated_at = NOW()
            """,
            (user.id, opx, external, Json(fee_rows)),
        )
        conn.commit()
        return get_refills(user, borrowed(conn), source_for)
    rows_json = [_normalize_refill_row(r.model_dump()) for r in payload.rows]
    rows_json = _sort_refill_rows(rows_json)
    row = conn.execute(
        """
        INSERT INTO investing_refills(user_id, rows, operating_expenses_usd, external_fees_usd, external_fees, updated_at)
        VALUES (%s, %s, %s, %s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET rows = EXCLUDED.rows,
                      operating_expenses_usd = EXCLUDED.operating_expenses_usd,
                      external_fees_usd = EXCLUDED.external_fees_usd,
                      external_fees = EXCLUDED.external_fees,
                      updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(rows_json), opx, external, Json(fee_rows)),
    ).fetchone()
    conn.commit()
    updated_at = str(row[0]) if row else None
    return InvestingRefillsResponse(
        rows=[InvestingRefillRow(**r) for r in rows_json],
        operating_expenses_usd=opx,
        external_fees_usd=external,
        external_fees=[ExternalFeeRow(**r) for r in fee_rows],
        updated_at=updated_at,
    )
