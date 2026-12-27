"""The assistant's chat: what is saved reaches the model, the account only when it is needed, and the conversation is
sent the way Gemini needs it.
Run: python -m unittest discover -s tests"""

import asyncio
import unittest
from contextlib import nullcontext
from types import SimpleNamespace
from unittest import mock

from fastapi import HTTPException
from pydantic import ValidationError

from app.assistant import router as assistant
from app.assistant.plan import PlanPayload
from app.assistant.router import ChatRequest, build_context, build_tools, chat, money_facts, system_instruction
from app.assistant.sections import Everything
from app.investing import chat as facts_module
from app.investing.wealth import InvestingRatesResponse
from app.llm.client import StructuredResult

# Stands in for the pool: what needs a connection is mocked, so it gets None.
NO_DB = lambda: nullcontext(None)  # noqa: E731
NO_BROKER = lambda user: None  # noqa: E731

USER = SimpleNamespace(id=7, email="me@example.com")
ACCOUNT = {"account": {"cash": "$844.98", "account_value": "$1,000.00"}, "positions": [{"ticker": "TSLA"}], "broker_data_unavailable": None}
DOCS = {
    "task_boards": {"tasks": [{"id": "1", "title": "Pay the rent", "status": "todo"}]},
    "cinema_titles": {"items": [{"id": "f", "title": "Dune", "score": 9, "tmdb_id": 5, "tmdb_media": "movie"}]},
}


class FakeLLM:
    """Answers with the given replies in turn; `use` calls tools first, as the model would."""

    def __init__(self, *replies, use=None):
        self.replies = list(replies) or ["Reply"]
        self.use = use
        self.calls = []
        self.usage = SimpleNamespace(summary=lambda: "")

    async def chat(self, messages, system_instruction, tools=None):
        self.calls.append((messages, system_instruction, tools))
        for name, args in (self.use or []) if len(self.calls) == 1 else []:
            await next(t for t in tools if t.name == name).run(args)
        return StructuredResult(value=self.replies.pop(0) if len(self.replies) > 1 else self.replies[0], model="m")


def turns(*contents):
    return [{"role": "user" if i % 2 == 0 else "assistant", "content": c} for i, c in enumerate(contents)]


def request(*contents, **more):
    return ChatRequest(messages=turns(*contents), today="2027-01-05", **more)


class Base(unittest.TestCase):
    def setUp(self):
        facts_module._account_cache.clear()
        self.gather = mock.Mock(return_value=(dict(ACCOUNT), 1000.0, {"TSLA"}))
        for module, name, value in (
            (facts_module, "_gather_portfolio", self.gather),
            (facts_module, "_portfolio_insights", lambda positions: {"fund_overlap": None}),
            (facts_module, "_load", lambda conn, user_id, key: None),
            (assistant, "load", lambda conn, user_id, plan: Everything(docs=DOCS, jobs=[], plan=plan)),
        ):
            patcher = mock.patch.object(module, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def run_chat(self, payload, llm):
        return asyncio.run(chat(payload, USER, NO_DB, llm, NO_BROKER, "key"))


class Context(Base):
    def test_what_is_open_goes_with_every_question(self):
        llm = FakeLLM()
        res = self.run_chat(request("What should I do today?"), llm)
        self.assertEqual(res.reply, "Reply")
        messages, system, _ = llm.calls[0]
        self.assertIn("Pay the rent", system)
        self.assertIn("2027-01-05", system)
        self.assertEqual([m.content for m in messages], ["What should I do today?"])

    def test_a_question_elsewhere_does_not_wait_for_the_broker(self):
        llm = FakeLLM()
        self.run_chat(request("Hi", page="/life/tasks"), llm)
        self.assertEqual(self.gather.call_count, 0)
        self.assertIn("read_investments", [t.name for t in llm.calls[0][2]])

    def test_on_investing_pages_the_account_is_there_at_once(self):
        llm = FakeLLM()
        self.run_chat(request("How much cash?", page="/investing/holdings"), llm)
        self.assertIn("$844.98", llm.calls[0][1])
        self.assertNotIn("read_investments", [t.name for t in llm.calls[0][2]])

    def test_a_conversation_reuses_the_account_for_a_while(self):
        for _ in range(3):
            build_context(NO_DB, USER, request("Hi", page="/investing"), NO_BROKER)
        self.assertEqual(self.gather.call_count, 1)

    def test_accounts_never_share_a_context(self):
        build_context(NO_DB, USER, request("Hi", page="/investing"), NO_BROKER)
        build_context(NO_DB, SimpleNamespace(id=8, email="x@example.com"), request("Hi", page="/investing"), NO_BROKER)
        self.assertEqual(self.gather.call_count, 2)

    def test_a_broker_outage_is_flagged_and_not_remembered(self):
        self.gather.return_value = ({**ACCOUNT, "broker_data_unavailable": True}, 1000.0, set())
        self.assertTrue(self.run_chat(request("Hi", page="/investing"), FakeLLM()).stale_data)
        self.assertTrue(self.run_chat(request("Hi"), FakeLLM(use=[("read_investments", {})])).stale_data)
        self.assertEqual(self.gather.call_count, 2)

    def test_no_holdings_still_answers(self):
        self.gather.side_effect = HTTPException(status_code=404, detail="No holdings")
        llm = FakeLLM()
        self.run_chat(request("Hi", page="/investing"), llm)
        self.assertIn("no holdings", llm.calls[0][1])

    def test_the_open_stock_is_added_and_a_failure_there_is_survivable(self):
        with mock.patch.object(facts_module, "fetch_detail", return_value=None):
            context, _ = build_context(NO_DB, USER, request("Hi", ticker="aapl"), NO_BROKER)
        self.assertIsNone(context["stock_open_on_screen"])
        self.assertIn("stock_open_on_screen", system_instruction(context))


class Answers(Base):
    def test_a_figure_from_a_lookup_passes_the_check(self):
        llm = FakeLLM("You have $844.98 in cash.", use=[("read_investments", {})])
        res = self.run_chat(request("Cash?"), llm)
        self.assertFalse(res.corrected)
        self.assertEqual(res.looked_up, ["read_investments"])

    def test_an_invented_figure_is_rewritten_once(self):
        llm = FakeLLM("You have $5,555 in cash.", "I don't see your cash.")
        res = self.run_chat(request("Cash?"), llm)
        self.assertTrue(res.corrected)
        self.assertEqual(res.reply, "I don't see your cash.")
        self.assertEqual(len(llm.calls), 2)

    def test_a_figure_from_earlier_in_the_conversation_is_known(self):
        res = self.run_chat(request("Cash?", "You have $844.98.", "Say it again"), FakeLLM("You have $844.98."))
        self.assertFalse(res.corrected)

    def test_a_film_from_tmdb_says_whether_it_is_yours(self):
        everything = Everything(docs=DOCS, jobs=[], plan=PlanPayload())
        details = SimpleNamespace(tmdb_id=5, tmdb_media="movie", model_dump=lambda **_: {"title": "Dune"})
        with mock.patch.object(assistant, "_best_match", return_value=details), mock.patch.object(assistant, "_language", return_value="uk-UA"):
            mine = assistant._film(NO_DB, USER, "key", everything, "Dune", "film", None)
            details.tmdb_id = 6
            other = assistant._film(NO_DB, USER, "key", everything, "Dune", "film", None)
        self.assertEqual(mine["in_their_list"], {"score": 9})
        self.assertEqual(other["in_their_list"], "not in their list")

    def test_without_a_tmdb_key_there_is_no_film_search(self):
        everything = Everything(docs={}, jobs=[], plan=PlanPayload())
        names = [t.name for t in build_tools(NO_DB, USER, NO_BROKER, "", everything, {}, {}, {})]
        self.assertNotIn("find_film", names)


class Money(Base):
    def test_net_worth_adds_up_as_the_total_page_does(self):
        docs = {
            "investing_total": {"accounts": [
                {"id": "1", "name": "Broker", "category": "stocks", "source": "stocks"},
                {"id": "2", "name": "Coins", "category": "crypto", "source": "crypto"},
                {"id": "3", "name": "Card", "category": "savings", "amount": "4000", "currency": "UAH"},
                {"id": "4", "name": "Loan", "category": "i_owe", "amount": "50", "currency": "USD"},
            ]},
            "investing_crypto": {"trades": [{"id": "a", "date": "2026-01-01", "coin": "BTC", "amount": 0.01, "price": 50000, "usd": 500}]},
        }
        with (
            mock.patch.object(assistant, "read_document", lambda conn, table, user_id: (docs[table], None)),
            mock.patch.object(assistant, "get_rates", lambda user: InvestingRatesResponse(to_usd={"USD": 1.0, "UAH": 0.025})),
            mock.patch.object(assistant, "_enrich_picking_rows", lambda rows: [{"ticker": "BTC-USD", "current_price": "60000"}]),
        ):
            facts = money_facts(NO_DB, USER, NO_BROKER)
        self.assertEqual(facts["net_worth_now"], "$1,650.00")  # 1000 + 600 + 100 − 50
        self.assertTrue(facts["net_worth_is_complete"])


class Conversation(Base):
    def test_only_recent_messages_are_sent_and_the_first_is_the_users(self):
        llm = FakeLLM()
        self.run_chat(request(*[f"m{i}" for i in range(31)]), llm)
        sent = llm.calls[0][0]
        self.assertLessEqual(len(sent), 20)
        self.assertEqual(sent[0].role, "user")
        self.assertEqual(sent[-1].content, "m30")

    def test_must_end_with_a_user_message(self):
        with self.assertRaises(ValidationError):
            request("Hi", "Hello")

    def test_rejects_blank_too_long_and_odd_tickers(self):
        with self.assertRaises(ValidationError):
            request("   ")
        with self.assertRaises(ValidationError):
            request("x" * 4001)
        with self.assertRaises(ValidationError):
            request("Hi", ticker="../etc")

    def test_a_long_answer_does_not_end_the_conversation(self):
        self.assertEqual(len(request("Hi", "x" * 9000, "More").messages), 3)

    def test_without_a_key_it_says_so(self):
        with self.assertRaises(HTTPException) as caught:
            self.run_chat(request("Hi"), None)
        self.assertEqual(caught.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
