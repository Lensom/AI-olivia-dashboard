"""The shared read and whole-document save of a section, and Career's merged saves holding the row while they merge.
Run: python -m unittest discover -s tests"""

import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from fastapi import HTTPException

from app.career.router import CareerSave, save_career
from app.documents import read_document, save_document

SAVED = datetime(2026, 12, 1, 9, 30, tzinfo=timezone.utc)


class Conn:
    """A row with `data` saved at `updated_at` (None: nothing saved yet). Records the SQL it was sent."""

    def __init__(self, data=None, updated_at=None):
        self.data = data
        self.updated_at = updated_at
        self.sql = []
        self.commits = 0

    def execute(self, query, params=None):
        text = query.as_string(None) if hasattr(query, "as_string") else query
        self.sql.append(text)
        if text.lstrip().startswith("INSERT"):
            return SimpleNamespace(fetchone=lambda: (SAVED + timedelta(minutes=1),), rowcount=0)
        if self.updated_at is None:
            return SimpleNamespace(fetchone=lambda: None)
        if text.startswith("SELECT updated_at"):
            return SimpleNamespace(fetchone=lambda: (self.updated_at,))
        return SimpleNamespace(fetchone=lambda: (self.data, self.updated_at))

    def commit(self):
        self.commits += 1


class ReadDocument(unittest.TestCase):
    def test_nothing_saved_yet_reads_as_no_document_and_no_version(self):
        self.assertEqual(read_document(Conn(), "task_boards", 1), (None, None))

    def test_a_saved_document_comes_with_its_version(self):
        data, version = read_document(Conn({"tasks": []}, SAVED), "task_boards", 1)
        self.assertEqual(data, {"tasks": []})
        self.assertEqual(version, str(SAVED))

    def test_data_that_is_not_an_object_reads_as_empty_but_keeps_its_version(self):
        self.assertEqual(read_document(Conn(["broken"], SAVED), "task_boards", 1), ({}, str(SAVED)))

    def test_the_table_name_is_quoted_as_an_identifier(self):
        conn = Conn()
        read_document(conn, "task_boards", 1)
        self.assertIn('"task_boards"', conn.sql[0])


class SaveDocument(unittest.TestCase):
    def test_a_save_from_the_current_version_is_stored_committed_and_returns_the_new_version(self):
        conn = Conn({"tasks": []}, SAVED)
        version = save_document(conn, "task_boards", 1, str(SAVED), {"tasks": []})
        self.assertEqual(version, str(SAVED + timedelta(minutes=1)))
        self.assertEqual(conn.commits, 1)
        self.assertTrue(any(q.lstrip().startswith("INSERT") for q in conn.sql))

    def test_a_save_from_an_older_version_is_refused_and_nothing_is_written(self):
        conn = Conn({"tasks": []}, SAVED + timedelta(seconds=5))
        with self.assertRaises(HTTPException) as caught:
            save_document(conn, "task_boards", 1, str(SAVED), {"tasks": []})
        self.assertEqual(caught.exception.status_code, 409)
        self.assertFalse(any(q.lstrip().startswith("INSERT") for q in conn.sql))
        self.assertEqual(conn.commits, 0)


class CareerMerge(unittest.TestCase):
    def test_a_partial_save_locks_the_row_before_merging_and_keeps_the_parts_not_sent(self):
        conn = Conn({"checks": {"a": True}, "notes": {"n": "kept"}}, SAVED)
        user = SimpleNamespace(id=1)
        saved = save_career(CareerSave(checks={"b": True}), user, conn)
        self.assertIn("FOR UPDATE", conn.sql[0])
        self.assertEqual(saved.checks, {"b": True})
        self.assertEqual(saved.notes, {"n": "kept"})


if __name__ == "__main__":
    unittest.main()
