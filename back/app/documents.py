"""One JSON document per user per section: the read and the whole-document save most sections share.

Each section's table is `(user_id PK, data JSONB, updated_at)`. The save always goes through `check_base_version`,
so a section that uses `save_document` can't forget it and silently overwrite what another tab saved since.
"""

from __future__ import annotations

from typing import Any

from psycopg import Connection, sql
from psycopg.types.json import Json

from app.versioning import check_base_version


def read_document(conn: Connection, table: str, user_id: int) -> tuple[dict[str, Any] | None, str | None]:
    """The saved document and its version; (None, None) before the first save. Data that isn't an object reads as {}."""
    row = conn.execute(
        sql.SQL("SELECT data, updated_at FROM {} WHERE user_id = %s").format(sql.Identifier(table)),
        (user_id,),
    ).fetchone()
    if not row:
        return None, None
    return (row[0] if isinstance(row[0], dict) else {}), str(row[1])


def save_document(conn: Connection, table: str, user_id: int, base_version: str | None, data: dict[str, Any]) -> str | None:
    """Replaces the document if `base_version` is still current (409 otherwise) and returns the new version."""
    check_base_version(conn, table, user_id, base_version)
    row = conn.execute(
        sql.SQL(
            """
            INSERT INTO {}(user_id, data, updated_at)
            VALUES (%s, %s, NOW())
            ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
            RETURNING updated_at
            """
        ).format(sql.Identifier(table)),
        (user_id, Json(data)),
    ).fetchone()
    conn.commit()
    return str(row[0]) if row else None
