"""Life → Plans: what a year's checklist and roadmap accept. Run: python -m unittest discover -s tests"""

import unittest

from pydantic import ValidationError

from app.plans.router import Plans


def year(n=2027, **extra):
    return {"id": f"y{n}", "year": n, **extra}


def checklist(*items):
    return Plans(years=[year(groups=[{"id": "g", "title": "Finance", "items": list(items)}])]).years[0].groups[0].items


class Checklist(unittest.TestCase):
    def test_an_old_year_is_just_a_checklist(self):
        y = Plans(years=[year(2020)]).years[0]
        self.assertEqual((y.title, y.groups, y.roadmap), ("", [], None))

    def test_items_nest_one_level_and_deeper_levels_are_dropped(self):
        [item] = checklist({"id": "a", "text": "For me", "children": [{"id": "b", "text": "Seiko", "done": True, "children": [{"id": "c", "text": "x"}]}]})
        self.assertEqual((item.done, item.children[0].text, item.children[0].done), (False, "Seiko", True))
        self.assertFalse(hasattr(item.children[0], "children"))

    def test_an_item_needs_text(self):
        for blank in ("", "   "):
            with self.assertRaises(ValidationError):
                checklist({"id": "a", "text": blank})

    def test_a_group_may_have_no_heading(self):
        self.assertEqual(Plans(years=[year(groups=[{"id": "g", "title": "  "}])]).years[0].groups[0].title, "")

    def test_each_year_appears_once(self):
        with self.assertRaises(ValidationError):
            Plans(years=[year(2027), {**year(2027), "id": "other"}])


class RoadmapModel(unittest.TestCase):
    def test_a_new_roadmap_has_twelve_empty_months(self):
        r = Plans(years=[year(roadmap={})]).years[0].roadmap
        self.assertEqual(len(r.months), 12)
        self.assertEqual(r.months[0].steps, [])

    def test_a_roadmap_is_always_twelve_months(self):
        with self.assertRaises(ValidationError):
            Plans(years=[year(roadmap={"months": [{}] * 11})])

    def test_steps_keep_their_area_and_tick(self):
        months = [{}] * 12
        months[3] = {"title": "Offer", "steps": [{"id": "s", "text": "Visa", "area": "nl", "done": True}]}
        step = Plans(years=[year(roadmap={"months": months})]).years[0].roadmap.months[3].steps[0]
        self.assertEqual((step.area, step.done), ("nl", True))

    def test_an_area_colour_is_only_a_plain_hex(self):
        ok = Plans(years=[year(roadmap={"areas": [{"key": "nl", "name": "NL", "color": "#ff6a00"}]})])
        self.assertEqual(ok.years[0].roadmap.areas[0].color, "#ff6a00")
        for bad in ("red", "#fff", "#ff6a00;background:url(x)"):
            with self.assertRaises(ValidationError):
                Plans(years=[year(roadmap={"areas": [{"key": "nl", "name": "NL", "color": bad}]})])

    def test_a_stage_starts_at_a_real_month(self):
        with self.assertRaises(ValidationError):
            Plans(years=[year(roadmap={"stages": [{"month": 12, "title": "Late"}]})])


if __name__ == "__main__":
    unittest.main()
