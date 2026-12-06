"""Wikidata labels: a name kept only under "mul" (shared by every language) is still found.
Run: python -m unittest discover -s tests"""

import unittest
from unittest import mock

from app.library import wikidata as wd

HARRY_POTTER = {"labels": {"uk": {"value": "Гаррі Поттер"}, "mul": {"value": "Harry Potter"}}}


class Labels(unittest.TestCase):
    def test_a_series_named_only_under_mul_has_an_english_name(self):
        self.assertEqual(wd.label(HARRY_POTTER, "en", "en"), "Harry Potter")

    def test_a_label_in_the_asked_language_wins_over_mul(self):
        self.assertEqual(wd.label(HARRY_POTTER, "uk", "en"), "Гаррі Поттер")

    def test_no_label_at_all_is_an_empty_name(self):
        self.assertEqual(wd.label({"labels": {}}, "en"), "")

    def test_entities_always_ask_for_mul_labels(self):
        with mock.patch.object(wd, "api", return_value={"entities": {}}) as api:
            wd.entities(["Q8337"], props="labels", languages="en")
            wd.entities(["Q8337"], props="labels", languages="uk|mul")
        self.assertEqual([c.args[0]["languages"] for c in api.call_args_list], ["en|mul", "uk|mul"])


if __name__ == "__main__":
    unittest.main()
