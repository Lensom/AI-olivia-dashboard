"""Backup: everything you saved as one JSON file, and earlier versions of each section to go back to.

Every save replaces a section's whole document, so a wrong mass edit or delete used to be final. Before a save,
`keep_history` (app/documents.py) copies the version it replaces; here you list those copies and restore one. A restore
keeps what it replaces too, so it can be undone the same way. Open tabs of that section then get the reload banner on
their next save instead of writing their older copy back over the restored one.

The export is for keeping your own copy: every table that holds your data, your rows only, without the password hash
or anything shared between accounts (the cache of public data, failed logins)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from psycopg import Connection, sql
from psycopg.rows import dict_row
from psycopg.types.json import Json
from pydantic import BaseModel

from app.auth.router import get_conn, get_current_user
from app.auth.schemas import UserResponse
from app.documents import HISTORY_TABLES, keep_history

router = APIRouter(prefix="/backup", tags=["backup"])

# Every table with a user_id column, in the order the file lists them. document_history is left out: it's copies of
# the documents already in the file.
EXPORT_TABLES = (
    "categories",
    "subcategories",
    "task_boards",
    "plan_years",
    "improvement_lists",
    "roadmap_progress",
    "career_progress",
    "job_search_profiles",
    "job_search_jobs",
    "purchase_lists",
    "collection_lists",
    "places_lists",
    "game_lists",
    "life_pages",
    "cinema_titles",
    "library_items",
    "investing_holdings",
    "investing_activities",
    "investing_capital_entries",
    "investing_refills",
    "investing_broker",
    "investing_picking",
    "investing_notes",
    "investing_metrics",
    "investing_total",
    "investing_crypto",
    "investing_ai_analyses",
    "investing_manual_archive",
)


class HistoryEntry(BaseModel):
    id: int
    doc: str
    name: str
    saved_at: str | None = None
    size: int = 0


class Restored(BaseModel):
    doc: str
    name: str
    updated_at: str


def export_rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """A table's rows for the file: dates as ISO text, without user_id (it's the same in every row and says nothing)."""
    return [jsonable_encoder({k: v for k, v in r.items() if k != "user_id"}) for r in rows]


@router.get("/export")
def export_all(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
) -> dict[str, Any]:
    tables: dict[str, list[dict[str, Any]]] = {}
    with conn.cursor(row_factory=dict_row) as cur:
        for table in EXPORT_TABLES:
            cur.execute(sql.SQL("SELECT * FROM {} WHERE user_id = %s").format(sql.Identifier(table)), (user.id,))
            tables[table] = export_rows(cur.fetchall())
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "account": user.email,
        "tables": tables,
    }


@router.get("/history", response_model=list[HistoryEntry])
def list_history(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    rows = conn.execute(
        "SELECT id, doc, saved_at, octet_length(data::text) FROM document_history WHERE user_id = %s ORDER BY doc, id DESC",
        (user.id,),
    ).fetchall()
    return [
        HistoryEntry(id=r[0], doc=r[1], name=HISTORY_TABLES[r[1]], saved_at=str(r[2]) if r[2] else None, size=r[3] or 0)
        for r in rows
        if r[1] in HISTORY_TABLES
    ]


def restored_data(doc: str, data: Any) -> dict[str, Any]:
    """What a restore writes. Career's part versions are dropped, so a tab still holding the newer ones is refused
    (its "seen" version no longer matches) instead of saving its parts over the restored document."""
    data = dict(data) if isinstance(data, dict) else {}
    if doc == "career_progress":
        data.pop("versions", None)
    return data


@router.post("/history/{entry_id}/restore", response_model=Restored)
def restore(
    entry_id: int,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    row = conn.execute(
        "SELECT doc, data FROM document_history WHERE id = %s AND user_id = %s",
        (entry_id, user.id),
    ).fetchone()
    if not row or row[0] not in HISTORY_TABLES:
        raise HTTPException(status_code=404, detail="That version is no longer kept")
    doc, data = row
    table = sql.Identifier(doc)
    # Hold the section's row so a save arriving meanwhile waits and then meets the new version (409), not the old one.
    conn.execute(sql.SQL("SELECT 1 FROM {} WHERE user_id = %s FOR UPDATE").format(table), (user.id,))
    keep_history(conn, doc, user.id, force=True)
    saved = conn.execute(
        sql.SQL(
            """
            INSERT INTO {}(user_id, data, updated_at)
            VALUES (%s, %s, NOW())
            ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
            RETURNING updated_at
            """
        ).format(table),
        (user.id, Json(restored_data(doc, data))),
    ).fetchone()
    conn.commit()
    return Restored(doc=doc, name=HISTORY_TABLES[doc], updated_at=str(saved[0]))
