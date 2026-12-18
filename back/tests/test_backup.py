"""Backup: copies of a section's earlier versions before a save, restoring one, and the export of all your data.
Run: python -m unittest discover -s tests"""

import unittest
from datetime import datetime, timezone
from types import SimpleNamespace

from fastapi import HTTPException

from app.backup.router import EXPORT_TABLES, export_rows, restore, restored_data
from app.documents import HISTORY_TABLES, keep_history, save_document

SAVED = datetime(2026, 12, 1, 9, 30, tzinfo=timezone.utc)
USER = SimpleNamespace(id=7, email="owner@example.com")


class Conn:
    """Answers the history INSERT with `copied` rows and the lookup of a kept version with `entry`; records the SQL."""

    def __init__(self, copied=1, entry=None):
        self.copied = copied
        self.entry = entry
        self.sql = []
        self.params = []
        self.commits = 0

    def execute(self, query, params=None):
        text = query.as_string(None) if hasattr(query, "as_string") else query
        self.sql.append(text)
        self.params.append(params)
        if "INSERT INTO document_history" in text:
            return SimpleNamespace(rowcount=self.copied, fetchone=lambda: None)
        if text.lstrip().startswith("INSERT"):
            return SimpleNamespace(rowcount=1, fetchone=lambda: (SAVED,))
        if "FROM document_history WHERE id" in text:
            return SimpleNamespace(fetchone=lambda: self.entry)
        return SimpleNamespace(rowcount=0, fetchone=lambda: None)

    def commit(self):
        self.commits += 1


class KeepHistory(unittest.TestCase):
    def test_a_save_copies_the_version_it_replaces_first(self):
        conn = Conn()
        save_document(conn, "task_boards", 7, None, {"tasks": []})
        copy = next(i for i, q in enumerate(conn.sql) if "INSERT INTO document_history" in q)
        write = next(i for i, q in enumerate(conn.sql) if 'INSERT INTO "task_boards"' in q)
        self.assertLess(copy, write)

    def test_a_copy_is_skipped_while_a_recent_one_exists_but_a_restore_always_keeps_one(self):
        conn = Conn()
        keep_history(conn, "task_boards", 7)
        self.assertIn("NOT EXISTS", conn.sql[0])
        conn = Conn()
        keep_history(conn, "task_boards", 7, force=True)
        self.assertNotIn("NOT EXISTS", conn.sql[0])

    def test_only_the_newest_copies_are_kept_and_only_after_a_new_one(self):
        conn = Conn(copied=1)
        self.assertTrue(keep_history(conn, "task_boards", 7))
        self.assertTrue(any(q.lstrip().startswith("DELETE FROM document_history") for q in conn.sql))
        conn = Conn(copied=0)
        self.assertFalse(keep_history(conn, "task_boards", 7))
        self.assertFalse(any(q.lstrip().startswith("DELETE") for q in conn.sql))

    def test_a_table_outside_the_list_is_never_copied(self):
        conn = Conn()
        self.assertFalse(keep_history(conn, "users", 7))
        self.assertEqual(conn.sql, [])

    def test_copies_are_scoped_to_the_account(self):
        conn = Conn()
        keep_history(conn, "task_boards", 7)
        self.assertIn("WHERE user_id = %(u)s", conn.sql[0])
        self.assertEqual(conn.params[0]["u"], 7)


class Restore(unittest.TestCase):
    def test_a_version_of_another_account_or_gone_is_not_found(self):
        conn = Conn(entry=None)
        with self.assertRaises(HTTPException) as caught:
            restore(5, USER, conn)
        self.assertEqual(caught.exception.status_code, 404)
        self.assertEqual(conn.params[0], (5, 7))
        self.assertEqual(conn.commits, 0)

    def test_restoring_keeps_the_current_version_then_writes_the_old_one(self):
        conn = Conn(entry=("purchase_lists", {"lists": []}))
        out = restore(5, USER, conn)
        self.assertEqual((out.doc, out.name), ("purchase_lists", "Purchases"))
        self.assertTrue(any("FOR UPDATE" in q for q in conn.sql))
        copy = next(i for i, q in enumerate(conn.sql) if "INSERT INTO document_history" in q)
        write = next(i for i, q in enumerate(conn.sql) if 'INSERT INTO "purchase_lists"' in q)
        self.assertLess(copy, write)
        self.assertNotIn("NOT EXISTS", conn.sql[copy])
        self.assertEqual(conn.commits, 1)

    def test_a_kept_row_naming_an_unknown_table_is_refused(self):
        with self.assertRaises(HTTPException):
            restore(5, USER, Conn(entry=("users", {})))

    def test_a_restored_career_drops_its_part_versions_so_older_tabs_are_refused(self):
        data = restored_data("career_progress", {"applications": [], "versions": {"applications": "abc"}})
        self.assertEqual(data, {"applications": []})
        self.assertEqual(restored_data("task_boards", {"versions": 1}), {"versions": 1})


class Export(unittest.TestCase):
    def test_rows_drop_the_user_id_and_dates_become_text(self):
        rows = export_rows([{"user_id": 7, "data": {"a": 1}, "updated_at": SAVED}])
        self.assertEqual(rows, [{"data": {"a": 1}, "updated_at": SAVED.isoformat()}])

    def test_every_section_with_a_history_is_also_in_the_export_and_shared_tables_are_not(self):
        self.assertTrue(set(HISTORY_TABLES) <= set(EXPORT_TABLES))
        for shared in ("users", "api_cache", "login_failures", "document_history"):
            self.assertNotIn(shared, EXPORT_TABLES)


if __name__ == "__main__":
    unittest.main()
