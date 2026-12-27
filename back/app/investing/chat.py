"""What the assistant (app/assistant/router.py) knows about your investments: the account, built from the same data
the pages show so every answer sees current numbers, and the get_stock tool for any other stock."""

from __future__ import annotations

import re
import time
from typing import Any

from fastapi import HTTPException
from fastapi.concurrency import run_in_threadpool

from app.auth.router import DbFactory, using
from app.auth.schemas import UserResponse
from app.investing.analysis import (
    _PORTFOLIO_KEY,
    BrokerSource,
    _company_facts,
    _fit_facts,
    _gather_portfolio,
    _load,
    _portfolio_insights,
    _stock_fit,
)
from app.investing.stock import fetch_detail
from app.investing.watchlist import get_news
from app.llm.client import Tool

_ACCOUNT_TTL = 120.0  # a conversation sends many requests in a row, and building the account takes seconds
_account_cache: dict[int, tuple[dict[str, Any], float]] = {}
_MAX_LOOKUPS = 5  # get_stock calls per message
_TICKER = re.compile(r"^[A-Z0-9.\-^=]{1,20}$")


def account_facts(db: DbFactory, user: UserResponse, source_for: BrokerSource) -> dict[str, Any]:
    """The whole account, with the evidence behind holdings and funds, and the last written review."""
    cached = _account_cache.get(user.id)
    if cached and time.time() - cached[1] < _ACCOUNT_TTL:
        return cached[0]
    try:
        facts, _, _ = _gather_portfolio(db, user, source_for)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise
        facts = {"portfolio": "The investor has no holdings yet."}
    else:
        facts.update(_portfolio_insights(facts["positions"]))
    saved = using(db, _load, user.id, _PORTFOLIO_KEY)
    if saved and isinstance(saved[0].get("analysis"), dict):
        facts["latest_saved_review"] = {"made_at": saved[1], **saved[0]["analysis"]}
    if not facts.get("broker_data_unavailable"):  # a broker outage shouldn't outlive the outage
        _account_cache[user.id] = (facts, time.time())
    return facts


def focus_facts(db: DbFactory, user: UserResponse, ticker: str, source_for: BrokerSource) -> dict[str, Any] | None:
    """The stock the investor has open. Nothing here is essential: without it the chat still works."""
    detail = fetch_detail(ticker)
    if detail is None:
        return None
    fit = _stock_fit(db, user, ticker, detail, source_for)
    news = get_news(ticker=ticker, user=user)
    return {
        "ticker": ticker,
        "name": detail.name,
        "price": f"${detail.price:,.2f}" if detail.price is not None and detail.currency == "USD" else detail.price,
        "company": _company_facts(detail),
        "your_buy_levels": {"strong_buy_until": fit.strong_buy, "may_buy_until": fit.may_buy},
        "buy_check": _fit_facts(fit),
        "recent_headlines": [f"{(n.published or '')[:10]} {n.title}".strip() for n in news.items[:8]],
    }


def stock_tool(db: DbFactory, user: UserResponse, source_for: BrokerSource, found: dict[str, Any]) -> Tool:
    """get_stock: the same facts as for the stock open on screen. What it returns is kept in `found` for the check."""

    async def run(args: dict[str, Any]) -> dict[str, Any]:
        ticker = str(args.get("ticker") or "").strip().upper()
        if not _TICKER.match(ticker):
            return {"error": "That isn't a ticker."}
        if ticker in found:
            return found[ticker]
        if len(found) >= _MAX_LOOKUPS:
            return {"error": f"At most {_MAX_LOOKUPS} lookups per message. Answer with what you have."}
        facts = await run_in_threadpool(focus_facts, db, user, ticker, source_for)
        found[ticker] = facts or {"error": f"No market data found for {ticker}. Check the ticker."}
        return found[ticker]

    return Tool(
        name="get_stock",
        description=(
            "Current data for one stock or fund by its ticker (e.g. NVDA, VOO, ASML.AS): price, company figures, the "
            "investor's own buy levels and whether a buy fits their portfolio, and recent headlines."
        ),
        parameters={
            "type": "object",
            "properties": {"ticker": {"type": "string", "description": "Ticker as listed, e.g. NVDA"}},
            "required": ["ticker"],
        },
        run=run,
    )
