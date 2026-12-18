"""A source that fails is named in the log with why, once a minute at most, and never with its URL.
Run: python -m unittest discover -s tests"""

import io
import unittest
from unittest import mock
from urllib.error import HTTPError, URLError

from app import logs
from app.investing import market


class SourceFailed(unittest.TestCase):
    def setUp(self):
        logs._last.clear()

    def test_a_failure_is_logged_with_the_source_and_the_reason(self):
        with self.assertLogs("olivia.sources", level="WARNING") as caught:
            logs.source_failed("Yahoo quotes", TimeoutError(), now=100.0)
        self.assertEqual(caught.output, ["WARNING:olivia.sources:Yahoo quotes failed: timed out"])

    def test_an_outage_is_one_line_a_minute_then_says_how_many_it_skipped(self):
        with self.assertLogs("olivia.sources", level="WARNING") as caught:
            self.assertTrue(logs.source_failed("Yahoo quotes", "x", now=100.0))
            for t in range(101, 130):
                self.assertFalse(logs.source_failed("Yahoo quotes", "x", now=float(t)))
            self.assertTrue(logs.source_failed("Yahoo quotes", "x", now=161.0))
        self.assertEqual(len(caught.output), 2)
        self.assertIn("(and 29 more since)", caught.output[1])

    def test_each_source_has_its_own_minute(self):
        with self.assertLogs("olivia.sources", level="WARNING") as caught:
            logs.source_failed("Yahoo quotes", "x", now=100.0)
            logs.source_failed("Finviz profiles", "x", now=100.0)
        self.assertEqual(len(caught.output), 2)

    def test_reasons_are_short_and_carry_no_url(self):
        url = "https://example.com/data?apikey=SECRET"
        refused = HTTPError(url, 429, "Too Many Requests", {}, io.BytesIO())
        self.addCleanup(refused.close)
        self.assertEqual(logs.reason(refused), "HTTP 429")
        self.assertEqual(logs.reason(URLError(ConnectionRefusedError())), "unreachable (ConnectionRefusedError)")
        self.assertEqual(logs.reason(URLError(TimeoutError())), "timed out")
        self.assertEqual(logs.reason(ValueError(url)), "ValueError")

    def test_a_quote_that_fails_still_gives_no_price_and_now_says_why(self):
        with mock.patch.object(market, "urlopen", side_effect=URLError(TimeoutError())):
            with self.assertLogs("olivia.sources", level="WARNING") as caught:
                self.assertIsNone(market._fetch_yahoo_chart_quote("AAPL"))
        self.assertEqual(caught.output, ["WARNING:olivia.sources:Yahoo quotes failed: timed out"])


if __name__ == "__main__":
    unittest.main()
