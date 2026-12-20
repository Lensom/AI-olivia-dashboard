"""Life → Roadmaps: what the progress document accepts. Run: python -m unittest discover -s tests"""

import unittest

from pydantic import ValidationError

from app.roadmaps.router import Roadmaps, with_career_learning


class Progress(unittest.TestCase):
    def test_an_empty_document_has_no_progress(self):
        self.assertEqual(Roadmaps().progress, {})

    def test_progress_is_kept_per_roadmap_and_item(self):
        r = Roadmaps(progress={"sport": {"c-squat": 2, "r-5k": 1}, "plans-2027": {"jan-cv": 2}})
        self.assertEqual(r.progress["sport"], {"c-squat": 2, "r-5k": 1})

    def test_an_item_is_only_in_progress_or_done(self):
        for bad in (0, 3, "done"):
            with self.assertRaises(ValidationError):
                Roadmaps(progress={"sport": {"c-squat": bad}})

    def test_slugs_and_ids_are_plain_lowercase(self):
        for bad in ({"Sport": {"a": 2}}, {"sport": {"A B": 2}}, {"sport": {"-a": 2}}, {"x" * 41: {"a": 2}}):
            with self.assertRaises(ValidationError):
                Roadmaps(progress=bad)

    def test_the_number_of_roadmaps_is_bounded(self):
        with self.assertRaises(ValidationError):
            Roadmaps(progress={f"r{i}": {} for i in range(21)})


class Weeks(unittest.TestCase):
    def test_a_document_from_before_the_weekly_review_still_loads(self):
        self.assertEqual(Roadmaps(**{"progress": {}, "days": {}}).weeks, {})

    def test_a_habit_is_kept_or_missed_for_its_week(self):
        r = Roadmaps(weeks={"2027-01-03": {"train": 1, "nophone": 0}})
        self.assertEqual(r.weeks["2027-01-03"], {"train": 1, "nophone": 0})

    def test_a_week_is_a_date_and_a_mark_is_only_kept_or_missed(self):
        for bad in ({"week 1": {"train": 1}}, {"2027-01-03": {"train": 2}}, {"2027-01-03": {"Train": 1}}):
            with self.assertRaises(ValidationError):
                Roadmaps(weeks=bad)


class Days(unittest.TestCase):
    def test_a_document_from_before_the_calendar_still_loads(self):
        self.assertEqual(Roadmaps(**{"progress": {"sport": {"c-squat": 2}}}).days, {})

    def test_a_moved_item_keeps_its_day(self):
        r = Roadmaps(days={"sport": {"c1-squat": "2027-01-12"}})
        self.assertEqual(r.days["sport"]["c1-squat"], "2027-01-12")

    def test_a_day_is_a_plain_date(self):
        for bad in ("2027-1-12", "12.01.2027", "2027-13-01", "2027-01-32", "2027-01-12T10:00", ""):
            with self.assertRaises(ValidationError):
                Roadmaps(days={"sport": {"c1-squat": bad}})


if __name__ == "__main__":
    unittest.main()


class CareerLearning(unittest.TestCase):
    """The learning roadmap moved here from Career: its progress is read from the career document until saved here."""

    def test_progress_from_career_shows_when_there_is_none_here(self):
        data = with_career_learning({"progress": {"sport": {"c-squat": 2}}}, {"progress": {"l-tok": 2, "p-sdk": 1}})
        self.assertEqual(data["progress"], {"sport": {"c-squat": 2}, "learning": {"l-tok": 2, "p-sdk": 1}})

    def test_progress_saved_here_wins_even_when_empty(self):
        data = with_career_learning({"progress": {"learning": {}}}, {"progress": {"l-tok": 2}})
        self.assertEqual(data["progress"], {"learning": {}})

    def test_odd_entries_in_the_career_document_are_left_out(self):
        data = with_career_learning({}, {"progress": {"l-tok": 2, "Bad Id": 2, "p-sdk": 3}})
        self.assertEqual(Roadmaps(**data).progress, {"learning": {"l-tok": 2}})

    def test_nothing_changes_without_career_progress(self):
        self.assertEqual(with_career_learning({}, None), {})
        self.assertEqual(with_career_learning({}, {"progress": {}}), {})
