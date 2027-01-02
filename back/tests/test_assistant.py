"""What the assistant reads: the day worked out from the roadmaps and progress, and the search over the sections.
Run: python -m unittest discover -s tests"""

import unittest
from datetime import date

from app.assistant.plan import PlanPayload, day_view, placed
from app.assistant.router import language_of
from app.assistant.sections import SECTIONS, Everything, look_up, mentioned, overview


def item(id, day="2027-01-05", **more):
    return {"roadmap": "sport", "id": id, "name": id.capitalize(), "day": day, **more}


def plan(*items, **more):
    return PlanPayload(roadmaps={"sport": "Sport", "year": "Year"}, items=list(items), **more)


def day(p, roadmaps=None, career=None, today=date(2027, 1, 5)):
    return day_view(p, roadmaps or {}, career or {}, today)


class Today(unittest.TestCase):
    def test_items_fall_on_today_before_or_after(self):
        d = day(plan(item("run"), item("swim", "2027-01-02"), item("ski", "2027-01-10"), item("far", "2027-06-01")))
        self.assertIn("Run", d["roadmap_items_planned_for_today"][0])
        self.assertEqual(d["roadmap_items_left_from_earlier_days"]["count"], 1)
        self.assertEqual(len(d["roadmap_items_coming_next"]), 1)

    def test_a_done_item_is_not_left_behind(self):
        d = day(plan(item("swim", "2027-01-02")), {"progress": {"sport": {"swim": 2}}})
        self.assertEqual(d["roadmap_items_left_from_earlier_days"]["count"], 0)

    def test_an_item_moved_in_the_calendar_is_on_its_new_day(self):
        d = day(plan(item("swim", "2027-01-02")), {"days": {"sport": {"swim": "2027-01-05"}}})
        self.assertIn("Swim", d["roadmap_items_planned_for_today"][0])

    def test_a_summary_item_can_be_done_with_some_of_the_items_it_follows(self):
        p = plan(item("sum", "2027-01-02", follows={"slug": "sport", "ids": ["a", "b", "c"], "need": 2}))
        self.assertEqual(placed(p, {"progress": {"sport": {"a": 2}}})[0].state, 1)
        self.assertEqual(placed(p, {"progress": {"sport": {"a": 2, "b": 2}}})[0].state, 2)

    def test_a_summary_item_is_done_when_the_items_it_follows_are(self):
        p = plan(item("sum", "2027-01-02", follows={"slug": "year", "ids": ["a", "b"]}))
        left = lambda progress: day(p, {"progress": {"year": progress}})["roadmap_items_left_from_earlier_days"]  # noqa: E731
        self.assertEqual(left({"a": 2, "b": 2})["count"], 0)
        self.assertIn("in progress", left({"a": 2})["latest"][0])

    def test_with_nothing_soon_it_names_the_next_day_that_has_something(self):
        d = day(plan(item("far", "2027-06-01"), item("later", "2027-07-01")))
        self.assertEqual(len(d["roadmap_items_coming_next"]), 1)
        self.assertIn("2027-06-01", d["roadmap_items_coming_next"][0])

    def test_the_job_search_week_counts_this_weeks_applications(self):
        week = {"label": "Week 1", "from_day": "2027-01-04", "to_day": "2027-01-10", "items": [{"id": "cv", "text": "CV"}, {"id": "li", "text": "LinkedIn"}]}
        career = {"checks": {"cv": True}, "applications": [{"applied": "2027-01-04"}, {"applied": "2026-12-01"}]}
        w = day(plan(career_weeks=[week]), career=career)["job_search"]
        self.assertEqual((w["status"], w["still_to_do"], w["done"], w["applications_sent_since_monday"]), ("on now", ["LinkedIn"], ["CV"], 1))
        self.assertIn("hasn't started", day(plan(career_weeks=[week]), today=date(2026, 12, 27))["job_search"]["status"])
        self.assertIsNone(day(plan(career_weeks=[week]), today=date(2027, 2, 1))["job_search"])

    def test_the_days_workout_is_apart_from_the_coming_ones(self):
        d = day(plan(workouts=["2027-01-05: A", "2027-01-07: B"]))
        self.assertEqual((d["workout_today"], d["workouts_coming"]), ("2027-01-05: A", ["2027-01-07: B"]))
        d = day(plan(workouts=["2027-01-05: A"]), {"progress": {"sport": {"wo-2027-01-05": 2}}})
        self.assertEqual(d["workout_today"], "2027-01-05: A [done]")

    def test_a_habit_with_a_turn_today_says_whether_it_is_done(self):
        habits = [{"id": "ro", "name": "Romanian", "from_day": "2027-01-04", "to_day": "2027-06-30", "days": [1], "day_name": "20 min"}]
        to_do = lambda **more: day(plan(habits=habits), **more)["habits"]["to_do_today"]  # noqa: E731
        self.assertEqual(to_do(), ["20 min [open]"])  # 5 January is a Tuesday
        self.assertEqual(to_do(roadmaps={"progress": {"rhythm": {"ro-2027-01-05": 2}}}), ["20 min [done]"])
        self.assertEqual(to_do(today=date(2027, 1, 6)), [])

    def test_sunday_asks_only_for_unmarked_habits(self):
        habits = [{"id": x, "name": x, "from_day": "2027-01-01", "to_day": "2027-12-31"} for x in ("water", "sleep")]
        h = day(plan(habits=habits), {"weeks": {"2027-01-10": {"water": 1}}}, today=date(2027, 1, 10))["habits"]
        self.assertEqual(h["to_mark_in_todays_review"], ["sleep"])
        self.assertEqual(h["last_sunday_review"]["water"], "kept")


FILMS = [
    {"id": "1", "title": "Дюна", "original_title": "Dune", "year": 2021, "status": "watched", "view_year": 2026, "score": 9, "directors": ["Дені Вільнев"], "overview": "Пустеля"},
    {"id": "2", "title": "Інтерстеллар", "original_title": "Interstellar", "year": 2014, "status": "watched", "view_year": 2020, "score": 10, "directors": ["Крістофер Нолан"]},
    {"id": "3", "title": "Одіссея", "original_title": "The Odyssey", "year": 2026, "status": "planned", "directors": ["Крістофер Нолан"], "next_air_date": "2027-01-10"},
]
DOCS = {
    "cinema_titles": {"items": FILMS, "lists": [{"id": "t", "title": "Top films", "entries": [{"id": "e", "title_id": "2"}]}]},
    "purchase_lists": {"lists": [{"id": "l", "title": "Tech", "items": [
        {"id": "a", "title": "Mouse", "planned": 100, "currency": "EUR"},
        {"id": "b", "title": "Desk", "planned": 200.5, "currency": "EUR"},
        {"id": "c", "title": "Lamp", "bought": True, "paid": 900, "currency": "UAH"},
    ]}]},
    "plan_years": {"years": [{"id": "y", "year": 2027, "groups": [{"id": "g", "title": "Me", "items": [{"id": "i", "text": "Buy a watch", "children": [{"id": "s", "text": "Seiko", "done": True}]}]}]}]},
    "places_lists": {"categories": [{"id": "c", "title": "Events", "items": [{"id": "p", "name": "Dune festival", "visited": False}]}]},
}
ALL = Everything(docs=DOCS, jobs=[], plan=plan(item("run")))


class LookUp(unittest.TestCase):
    def test_a_film_by_either_title_comes_with_its_details(self):
        for query in ("дюна", "Dune"):
            out = look_up(ALL, "films", query)
            self.assertEqual(out["matched"], 1)
            self.assertIn("my score 9/10", out["rows"][0])
            self.assertIn("Пустеля", out["rows"][0])

    def test_a_name_in_another_case_and_a_typo_still_find_it(self):
        self.assertEqual(look_up(ALL, "films", "фільми Нолана".split()[1])["matched"], 2)
        self.assertIn("Інтерстеллар", look_up(ALL, "films", "Інтерстелар")["rows"][0])

    def test_filters_and_counts_cover_everything_that_matched(self):
        out = look_up(ALL, "films")
        self.assertEqual(out["count_by_status"], {"watched": 2, "planned": 1})
        self.assertEqual(out["average_my_score"], 9.5)
        self.assertIn("Інтерстеллар", out["rows"][0])  # best first
        self.assertEqual(look_up(ALL, "films", status="watched", year=2026)["matched"], 1)

    def test_an_unknown_status_says_what_there_is(self):
        self.assertIn("planned", look_up(ALL, "films", status="seen")["note"])

    def test_purchases_are_summed_per_currency(self):
        self.assertEqual(look_up(ALL, "purchases", status="to buy")["sums"], {"expected, EUR": 300.5})

    def test_search_everywhere_names_the_sections(self):
        self.assertEqual(set(look_up(ALL, "all", "Dune")), {"films", "places"})
        self.assertIn("error", look_up(ALL, "all"))

    def test_every_section_reads_an_empty_account(self):
        empty = Everything(docs={}, jobs=[], plan=PlanPayload())
        for section in SECTIONS:
            self.assertEqual(look_up(empty, section)["matched"], 0)


class BeforeTheModel(unittest.TestCase):
    def test_rows_that_share_a_word_with_the_question_are_found(self):
        self.assertEqual(set(mentioned(ALL, "Що там з фестивалем Dune?")), {"films", "places"})
        self.assertEqual(mentioned(ALL, "Hi"), {})

    def test_the_language_of_a_question(self):
        for text, language in (
            ("что мне сегодня нужно сделать?", "Russian"), ("Какие планы?", "Russian"), ("Що подивитися?", "Ukrainian"),
            ("Скільки коштує?", "Ukrainian"), ("What is next?", "English"), ("Дюна", None),
        ):
            self.assertEqual(language_of(text), language, text)


class Overview(unittest.TestCase):
    def test_it_has_what_is_open_and_how_much_each_section_holds(self):
        o = overview(ALL, date(2027, 1, 5))
        self.assertIn("Seiko (done)", o["goals_of_the_year"][0])
        self.assertEqual(o["episodes_and_premieres_in_the_next_30_days"], ["2027-01-10: Одіссея"])
        self.assertEqual(o["what_each_section_holds"]["films"]["rows"], 3)


if __name__ == "__main__":
    unittest.main()
