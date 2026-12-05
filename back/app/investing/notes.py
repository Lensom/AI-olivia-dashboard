"""Investing notes: your rules as free text, with a starter set for a new account."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from psycopg import Connection

from app.auth.router import get_current_user, get_conn
from app.auth.schemas import UserResponse
from app.versioning import BaseVersion, check_base_version
from app.investing.schemas import InvestingNotesResponse, InvestingNotesUpdateRequest

router = APIRouter()


DEFAULT_INVESTING_NOTES = """* Distribution of money ~ 15% of shares
* Main goal - general money to ETFs
* Operating expenses are no more than 3,5%
* Minimum target - 6% per year

When to buy stocks?
- During earnings season, look for a company that is undervalued and buy
- Sell bonds, spend cash

When there is nothing to buy:
- Buy value ETFs, bonds, collect cash

Important:
* 20% of obligations - after 100k in portfolio
* After 100k portfolio, increase ETF from 40% to 50% (15/15/15/5)
"""


@router.get("/notes", response_model=InvestingNotesResponse)
def get_notes(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    row = conn.execute(
        "SELECT notes, updated_at FROM investing_notes WHERE user_id = %s",
        (user.id,),
    ).fetchone()
    if row:
        return InvestingNotesResponse(notes=row[0], updated_at=str(row[1]))

    inserted = conn.execute(
        """
        INSERT INTO investing_notes(user_id, notes, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET notes = investing_notes.notes
        RETURNING notes, updated_at
        """,
        (user.id, DEFAULT_INVESTING_NOTES),
    ).fetchone()
    conn.commit()
    if not inserted:
        return InvestingNotesResponse(notes=DEFAULT_INVESTING_NOTES, updated_at=None)
    return InvestingNotesResponse(notes=inserted[0], updated_at=str(inserted[1]))


@router.put("/notes", response_model=InvestingNotesResponse)
def update_notes(
    payload: InvestingNotesUpdateRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_notes", user.id, base_version)
    row = conn.execute(
        """
        INSERT INTO investing_notes(user_id, notes, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET notes = EXCLUDED.notes,
                      updated_at = NOW()
        RETURNING notes, updated_at
        """,
        (user.id, payload.notes),
    ).fetchone()
    conn.commit()
    if not row:
        return InvestingNotesResponse(notes=payload.notes, updated_at=None)
    return InvestingNotesResponse(notes=row[0], updated_at=str(row[1]))
