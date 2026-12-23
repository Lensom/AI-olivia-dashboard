"""A cold start whose tables are already in place runs no schema statements: on Vercel every new instance used to
run all of them, and their exclusive table locks queued a page's requests for 20 s and more.

Run: python -m unittest discover -s tests
"""

import unittest
from contextlib import contextmanager
from unittest import mock

from app import db


class FakeConn:
    def __init__(self):
        self.statements = []

    def execute(self, sql, params=None):
        self.statements.append(" ".join(sql.split()))

    def commit(self):
        pass


class FakePool:
    def __init__(self):
        self.conn = FakeConn()

    @contextmanager
    def connection(self):
        yield self.conn


class InitDbTest(unittest.TestCase):
    def run_init(self, stored):
        pool = FakePool()
        with mock.patch.object(db, "_stored_version", side_effect=stored):
            db.init_db(pool)
        return pool.conn.statements

    def test_a_start_with_the_schema_in_place_changes_nothing(self):
        self.assertEqual(self.run_init([db.schema_version()]), [])

    def test_a_changed_schema_is_applied_once_under_a_lock(self):
        statements = self.run_init([None, None])
        self.assertTrue(statements[0].startswith("SELECT pg_advisory_xact_lock"))
        self.assertTrue(any(s.startswith("CREATE TABLE IF NOT EXISTS users") for s in statements))
        self.assertTrue(statements[-1].startswith("INSERT INTO schema_version"))

    def test_an_instance_that_waited_for_another_finds_the_work_done(self):
        statements = self.run_init(["old", db.schema_version()])
        self.assertFalse(any(s.startswith("CREATE TABLE IF NOT EXISTS users") for s in statements))
        self.assertFalse(any(s.startswith("INSERT INTO schema_version") for s in statements))


class SchemaVersionTest(unittest.TestCase):
    def test_it_is_the_same_on_every_start(self):
        self.assertEqual(db.schema_version(), db.schema_version())

    def test_editing_the_schema_changes_it(self):
        before = db.schema_version()
        original = db._create_schema

        def edited(conn):
            original(conn)
            conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname TEXT")

        with mock.patch.object(db, "_create_schema", edited):
            self.assertNotEqual(db.schema_version(), before)


if __name__ == "__main__":
    unittest.main()
