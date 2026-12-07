"""Life → Roadmaps: what the progress document accepts. Run: python -m unittest discover -s tests"""

import unittest

from pydantic import ValidationError

from app.roadmaps.router import Roadmaps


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


if __name__ == "__main__":
    unittest.main()
