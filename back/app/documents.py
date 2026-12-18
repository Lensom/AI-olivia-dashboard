"""One JSON document per user per section: the read and the whole-document save most sections share.

Each section's table is `(user_id PK, data JSONB, updated_at)`. The save always goes through `check_base_version`,
so a section that uses `save_document` can't forget it and silently overwrite what another tab saved since.

Before a document is replaced, the version it replaces is copied to `document_history` (`keep_history`), so a mass
edit or a wrong delete can be undone from Backup. One copy per ten minutes per section is enough for that and keeps a
burst of small saves (ticking ten tasks) from filling the history with near copies; the last thirty are kept.
"""

from __future__ import annotations

from datetime import timedelta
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


# Sections whose whole document is kept in the history: table → the name Backup shows it under.
HISTORY_TABLES: dict[str, str] = {
    "task_boards": "Tasks",
    "plan_years": "Plans",
    "improvement_lists": "Improvements",
    "roadmap_progress": "Roadmaps",
    "career_progress": "Career",
    "purchase_lists": "Purchases",
    "collection_lists": "Collecting",
    "places_lists": "Must visit",
    "game_lists": "Games",
    "cinema_titles": "Cinematography",
    "library_items": "Library",
    "investing_total": "Total",
    "investing_crypto": "Crypto",
}
HISTORY_EVERY = timedelta(minutes=10)
HISTORY_KEEP = 30


def keep_history(conn: Connection, table: str, user_id: int, *, force: bool = False) -> bool:
    """Copies the stored document to the history before it's replaced; True if a copy was made.

    Skipped when the newest copy of this section is under ten minutes old, unless `force` (a restore always keeps
    what it replaces, so the restore itself can be undone). Doesn't commit: the save that follows does.
    """
    if table not in HISTORY_TABLES:
        return False
    recent = (
        ""
        if force
        else " AND NOT EXISTS (SELECT 1 FROM document_history WHERE user_id = %(u)s AND doc = %(t)s AND kept_at > NOW() - %(every)s)"
    )
    cur = conn.execute(
        sql.SQL(
            "INSERT INTO document_history(user_id, doc, data, saved_at) SELECT user_id, %(t)s, data, updated_at FROM {} WHERE user_id = %(u)s"
            + recent
        ).format(sql.Identifier(table)),
        {"u": user_id, "t": table, "every": HISTORY_EVERY},
    )
    if not cur.rowcount:
        return False
    conn.execute(
        """
        DELETE FROM document_history WHERE user_id = %(u)s AND doc = %(t)s AND id NOT IN (
            SELECT id FROM document_history WHERE user_id = %(u)s AND doc = %(t)s ORDER BY id DESC LIMIT %(keep)s
        )
        """,
        {"u": user_id, "t": table, "keep": HISTORY_KEEP},
    )
    return True


def save_document(conn: Connection, table: str, user_id: int, base_version: str | None, data: dict[str, Any]) -> str | None:
    """Replaces the document if `base_version` is still current (409 otherwise) and returns the new version."""
    check_base_version(conn, table, user_id, base_version)
    keep_history(conn, table, user_id)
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
