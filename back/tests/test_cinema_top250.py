"""Cinema → IMDb Top 250: the chart's copy, TMDB's facts and today's ratings.
Run: python -m unittest discover -s tests"""

import re
import unittest
from datetime import date
from types import SimpleNamespace
from unittest import mock

from fastapi import HTTPException

from app import cache
from app.cinema import top250
from app.cinema.top250_list import AS_OF, TOP_250
from tests.test_cache import Table

SHAWSHANK, GODFATHER = "tt0111161", "tt0068646"


class Chart(unittest.TestCase):
    def test_the_copy_holds_250_different_films_and_a_date(self):
        self.assertEqual(len({row[0] for row in TOP_250}), 250)
        self.assertEqual(len(TOP_250), 250)
        for imdb_id, title, year, rating in TOP_250:
            self.assertRegex(imdb_id, re.compile(r"^tt\d+$"))
            self.assertTrue(title and 1900 < year < 2100 and 7 < rating <= 10, title)
        date.fromisoformat(AS_OF)


class Endpoint(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.fail = False

        def tmdb(key, path, params):
            self.calls.append(path)
            if self.fail:
                raise HTTPException(status_code=502, detail="Could not reach TMDB.")
            if path.endswith(SHAWSHANK):
                return {"movie_results": [{"id": 278, "title": "Втеча з Шоушенка", "original_title": "The Shawshank Redemption", "poster_path": "/s.jpg", "genre_ids": [18]}]}
            return {"movie_results": []}

        for p in (
            mock.patch.object(top250, "_tmdb_get", tmdb),
            mock.patch.object(top250, "_imdb_lookup", lambda ids: {SHAWSHANK: (9.4, 3_300_000)}),
            mock.patch.object(top250, "source_failed", lambda *a: True),
        ):
            p.start()
            self.addCleanup(p.stop)
        cache.use_pool(Table())
        self.addCleanup(cache.use_pool, None)

    def ask(self, key="key"):
        return top250.top_250(SimpleNamespace(id=1), "uk-UA", key).films

    def test_a_film_gets_its_translated_title_poster_and_todays_rating(self):
        first = self.ask()[0]
        self.assertEqual((first.rank, first.title, first.english_title), (1, "Втеча з Шоушенка", "The Shawshank Redemption"))
        self.assertEqual((first.tmdb_id, first.imdb_rating, first.imdb_votes), (278, 9.4, 3_300_000))
        self.assertTrue(first.poster.endswith("/s.jpg"))

    def test_a_film_tmdb_or_the_ratings_dont_have_keeps_the_charts_title_and_rating(self):
        second = self.ask()[1]
        self.assertEqual((second.imdb_id, second.title, second.imdb_rating, second.tmdb_id), (GODFATHER, "The Godfather", TOP_250[1][3], None))

    def test_the_second_time_comes_from_the_cache(self):
        self.ask()
        self.calls.clear()
        self.assertEqual(self.ask()[0].tmdb_id, 278)
        self.assertEqual(self.calls, [])

    def test_when_tmdb_is_down_it_gives_up_early_shows_the_chart_and_asks_again_next_time(self):
        self.fail = True
        self.assertEqual(len(self.ask()), 250)
        self.assertLess(len(self.calls), 30)
        self.fail = False
        self.assertEqual(self.ask()[0].tmdb_id, 278)

    def test_without_a_tmdb_key_the_chart_still_shows(self):
        self.assertEqual(len(self.ask(key="")), 250)
        self.assertEqual(self.calls, [])


if __name__ == "__main__":
    unittest.main()
