"""The home cards' numbers count as the section pages do, from the few fields Postgres hands over.
Run: python -m unittest discover -s tests"""

import unittest
from types import SimpleNamespace

from app.home.router import get_summary, summarise


class Summarise(unittest.TestCase):
    def test_nothing_saved_anywhere_is_all_zeros(self):
        s = summarise(None, None, None, None, 2026)
        self.assertEqual(s.life.todo + s.cinema.watchlist + s.library.read_total, 0)

    def test_tasks_count_by_column_and_an_old_task_without_a_status_is_to_do(self):
        s = summarise(["todo", "in_progress", "completed", None, "hold"], [], [], [], 2026)
        self.assertEqual((s.life.todo, s.life.in_progress), (2, 1))

    def test_only_games_finished_this_year_count(self):
        s = summarise([], [2026, 2025, None, 2026], [], [], 2026)
        self.assertEqual(s.life.games_this_year, 2)

    def test_a_film_watched_this_year_counts_unless_it_is_still_on_the_watchlist(self):
        films = [["watched", 2026], ["dropped", 2026], ["planned", 2026], ["watched", 2025], [None, 2026], ["watching", None]]
        s = summarise([], [], films, [], 2026)
        self.assertEqual(s.cinema.watched_this_year, 3)  # watched, dropped and the old one without a status
        self.assertEqual((s.cinema.watching, s.cinema.watchlist), (1, 1))

    def test_books_read_this_year_go_by_the_finish_date(self):
        books = [["read", "2026-03-01"], ["read", "2025-12-31"], ["read", ""], ["reading", "2026-01-02"], [None, None], ["planned", ""]]
        s = summarise([], [], [], books, 2026)
        self.assertEqual(s.library.read_this_year, 1)
        self.assertEqual(s.library.reading, 1)
        self.assertEqual(s.library.read_total, 4)  # an old book without a status reads as read

    def test_the_endpoint_counts_only_the_signed_in_account(self):
        sent = {}

        def execute(query, params):
            sent.update(params)
            return SimpleNamespace(fetchone=lambda: (["todo"], None, None, None))

        s = get_summary(SimpleNamespace(id=42), SimpleNamespace(execute=execute), 2026)
        self.assertEqual(sent, {"u": 42})
        self.assertEqual(s.life.todo, 1)


if __name__ == "__main__":
    unittest.main()
