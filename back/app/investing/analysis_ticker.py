"""AI analysis of one ticker from the watchlist: what you entered about it plus the Finviz snapshot and headlines."""

from __future__ import annotations

import json
import re
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from psycopg import Connection
from pydantic import BaseModel, Field, ValidationInfo, field_validator

from app.auth.router import Db, DbFactory, get_conn, get_current_user, using
from app.auth.schemas import UserResponse
from app.investing.router import (
    _enrich_picking_rows,
    _normalize_stored_picking_row,
    _parse_date,
    get_activities,
    get_broker_source,
    get_holdings,
)
from app.investing.watchlist import _fetch_snapshot, get_news
from app.llm.client import LLMClient
from app.investing.analysis_common import (
    BrokerSource,
    Confidence,
    Verdict,
    _NOTES_LIMIT,
    _TICKER,
    _from_saved_copy,
    _load,
    _num,
    _one,
    _pct,
    _plain,
    _run,
    _save,
    _usd,
    get_llm,
)

router = APIRouter()


class StockAnalysis(BaseModel):
    """What Gemini returns (its response_schema) and what's stored."""

    verdict: Verdict = Field(description="Overall call for this investor at today's price.")
    confidence: Confidence
    headline: str = Field(description="One sentence: the verdict and the main reason.")
    summary: str = Field(description="2-4 sentences on the business and the stock right now.")
    price_vs_zones: str = Field(description="Where today's price sits against the investor's strong/may buy levels and the 52-week range.")
    goals_check: str = Field(description="Whether the investor's 1y and 5y price goals look realistic, using the implied returns given.")
    strengths: list[str] = Field(description="2-4 short bullet points.")
    risks: list[str] = Field(description="2-4 short bullet points.")
    action: str = Field(description="One concrete next step for this investor (buy, add, wait for a price, hold, trim, revisit goals).")

    @field_validator("headline", "summary", "price_vs_zones", "goals_check", "action")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be empty")
        return v

    @field_validator("strengths", "risks")
    @classmethod
    def _bullets(cls, v: list[str]) -> list[str]:
        items = [s.strip() for s in v if s and s.strip()]
        if not 1 <= len(items) <= 5:
            raise ValueError("give 2-4 non-empty items")
        return items

    @field_validator("headline", "summary", "action")
    @classmethod
    def _language(cls, v: str, info: ValidationInfo) -> str:
        # Ukrainian was asked for but the text has no Cyrillic: send it back for a repair.
        if (info.context or {}).get("lang") == "uk" and not re.search(r"[А-Яа-яІіЇїЄєҐґ]", v):
            raise ValueError("must be written in Ukrainian")
        return v


class AnalysisResponse(BaseModel):
    ticker: str
    analysis: StockAnalysis
    model: str  # the Gemini model that answered (may be a fallback)
    lang: str
    price: float | None = None  # price the analysis was made at
    stale_data: bool = False  # made from the saved copy because the broker didn't answer
    created_at: str


def _gather(
    db: DbFactory,
    user: UserResponse,
    ticker: str,
    source_for: BrokerSource,
    weight: float | None = None,
) -> tuple[dict[str, Any], float | None]:
    """Everything known about the ticker (with the arithmetic done here rather than by the model), and today's price."""
    picking = using(db, _one, "SELECT rows FROM investing_picking WHERE user_id = %s", (user.id,))
    rows = [_normalize_stored_picking_row(r) for r in (picking[0] if picking and isinstance(picking[0], list) else []) if isinstance(r, dict)]
    row = next((r for r in rows if r["ticker"].strip().upper() == ticker), None)

    held = get_holdings(user, db, source_for)
    holding = next((h.model_dump() for h in held.holdings if h.ticker.strip().upper() == ticker), None)
    if row is None and holding is None:
        raise HTTPException(status_code=404, detail="Ticker is not in your watchlist or portfolio")

    activities = get_activities(user, db, source_for)
    trades = [
        a.model_dump() for a in activities.activities
        if a.ticker.strip().upper() == ticker and a.type in ("buy", "sell")
    ]
    trades.sort(key=lambda a: _parse_date(a.get("date", "")))  # DD.MM.YYYY: as text, the order would be wrong
    notes = using(db, _one, "SELECT notes FROM investing_notes WHERE user_id = %s", (user.id,))

    snap = _fetch_snapshot(ticker)
    price = _num(_enrich_picking_rows([row])[0]["current_price"]) if row else None
    if price is None:
        price = snap.price if snap and snap.price else _num(holding.get("marketPrice")) if holding else None

    plan: dict[str, Any] = {}
    if row:
        strong, may = _num(row["strong_buy_until"]), _num(row["may_buy_until"])
        goal_1y, goal_5y = _num(row["price_goal_1y"]), _num(row["price_goal_5y"])
        plan = {
            "bucket": row["bucket"],
            "strong_buy_until": _usd(strong),
            "may_buy_until": _usd(may),
            "price_vs_strong_buy_pct": _pct(price, strong),
            "price_vs_may_buy_pct": _pct(price, may),
            "buy_right_now_note": row["buy_right_now"] or None,
            "price_goal_1y": _usd(goal_1y),
            "upside_to_1y_goal_pct": _pct(goal_1y, price),
            "price_goal_5y": _usd(goal_5y),
            "upside_to_5y_goal_pct": _pct(goal_5y, price),
            "implied_5y_annual_return_pct": f"{((goal_5y / price) ** 0.2 - 1) * 100:+.1f}%" if goal_5y and price else None,
            "notes": _plain(row["notes"]) or None,
        }

    position: dict[str, Any] | None = None
    if holding:
        avg = _num(holding.get("avgBuyPrice"))
        position = {
            "shares": holding.get("shares"),
            "avg_buy_price": _usd(avg),
            "unrealized_return_pct": _pct(price, avg),
            # The page sends the weight at live prices; the stored one is from the last save.
            "current_weight": f"{weight:.1f}%" if weight is not None else holding.get("currentWeight") or None,
            "target_weight": holding.get("targetWeight") or None,
        }

    facts = {
        "ticker": ticker,
        "name": (row or {}).get("name") or (holding or {}).get("name") or (snap.name if snap else ""),
        "industry": (row or {}).get("industry") or (holding or {}).get("industry") or (snap.sector if snap else ""),
        "price": _usd(price),
        "market": snap.model_dump(exclude_none=True) if snap else None,
        "your_plan": plan or None,
        "your_position": position,
        "your_trades": [
            {k: a.get(k) for k in ("date", "type", "count", "price", "currency")} for a in trades[-12:]
        ] or None,
        "general_investing_notes": _plain(notes[0])[:_NOTES_LIMIT] if notes and notes[0] else None,
        "broker_data_unavailable": _from_saved_copy(user, source_for, held, activities) or None,
    }
    return facts, price


_SYSTEM = """You are a careful equity analyst helping one private long-term investor review a stock
they track. Judge the stock against THIS investor's own plan (buy zones, price goals, notes,
position) as well as the market data. Use only the data given: when something is missing, say so
instead of guessing, and never invent figures, events or dates. The percentages in the data are
already computed; reuse them rather than recalculating. Be direct and specific; no generic filler.
This is decision support, not financial advice."""


def _prompt(facts: dict[str, Any], headlines: list[str], lang: str) -> str:
    language = "Ukrainian" if lang == "uk" else "English"
    news = "\n".join(f"- {h}" for h in headlines) or "(no recent headlines)"
    return f"""Analyse {facts["ticker"]} for this investor.

## Data (JSON)
{json.dumps(facts, ensure_ascii=False, indent=1, default=str)}

## Recent headlines
{news}

## Rules
- Write every text field in {language}; keep tickers as they are.
- Quote figures exactly as they appear in the data (e.g. "$564.00", "+10.6%"); don't round or restate them.
- Never show data field names (like may_buy_until); say "your strong-buy level", "your may-buy level", "your 1-year goal".
- verdict: strong_buy / buy = attractive to buy now at this price for this plan; hold = keep, don't add;
  wait = good company but wait for the investor's buy zone; trim = consider reducing (overweight,
  stretched valuation); avoid = thesis looks broken or the risk outweighs the upside.
- price_vs_zones: compare today's price with strong_buy_until / may_buy_until and the 52-week range.
- goals_check: say whether the 1y and 5y goals look realistic given growth, valuation and the implied
  annual return; suggest a range if they look off.
- If the investor owns it, take the position and target weight into account in `action`.
- If broker_data_unavailable is true, the broker didn't answer and the account figures are an older saved copy: say so in
  the summary and be careful with anything that depends on current cash or positions."""


@router.get("/{ticker}", response_model=AnalysisResponse | None)
def get_analysis(
    ticker: Annotated[str, _TICKER],
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    """The last saved analysis for the ticker, or null."""
    saved = _load(conn, user.id, ticker.upper())
    if not saved:
        return None
    try:
        return AnalysisResponse(**saved[0], created_at=saved[1])
    except Exception:  # stored with an older shape
        return None


@router.post("/{ticker}", response_model=AnalysisResponse)
async def analyze(
    ticker: Annotated[str, _TICKER],
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
    llm: Annotated[LLMClient | None, Depends(get_llm)],
    source_for: Annotated[BrokerSource, Depends(get_broker_source)],
    lang: Annotated[Literal["en", "uk"], Query()] = "en",
    weight: Annotated[float | None, Query(ge=0, le=100, description="Your current portfolio weight, %")] = None,
):
    if llm is None:
        raise HTTPException(status_code=503, detail="AI analysis is not configured: set GEMINI_API_KEY in back/.env")
    sym = ticker.upper()
    facts, price = await run_in_threadpool(_gather, db, user, sym, source_for, weight)
    news = await run_in_threadpool(get_news, ticker=sym, user=user)
    headlines = [f"{(n.published or '')[:10]} {n.title}".strip() for n in news.items[:8]]
    result = await _run(llm, _prompt(facts, headlines, lang), StockAnalysis, label=sym, context={"lang": lang}, system=_SYSTEM)
    data = {
        "ticker": sym,
        "analysis": result.value.model_dump(),
        "model": result.model,
        "lang": lang,
        "price": price,
        "stale_data": bool(facts["broker_data_unavailable"]),
    }
    created_at = await run_in_threadpool(using, db, _save, user.id, sym, data)
    return AnalysisResponse(**data, created_at=created_at)
