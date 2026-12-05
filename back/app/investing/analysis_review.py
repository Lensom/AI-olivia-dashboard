"""The stock page's buy decision: plain arithmetic on your price levels and room in the portfolio (compute_fit),
and Gemini's review of the company on top, which can refuse a buy your rules allow but not the other way round."""

from __future__ import annotations

import json
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from psycopg import Connection
from pydantic import BaseModel, Field, ValidationInfo, field_validator

from app.auth.router import Db, DbFactory, get_conn, get_current_user, using
from app.auth.schemas import UserResponse
from app.investing.router import _enrich_picking_rows, _normalize_stored_picking_row, get_broker_source
from app.investing.stock import StockDetail, fetch_detail
from app.investing.watchlist import get_news
from app.llm.client import LLMClient
from app.investing.analysis_common import (
    BrokerSource,
    Confidence,
    _TICKER,
    _account_holdings,
    _load,
    _money,
    _num,
    _one,
    _pct,
    _percent_text,
    _ratio,
    _run,
    _save,
    get_llm,
)
from app.investing.analysis_portfolio import _gather_portfolio
from app.investing.analysis_ticker import StockAnalysis, _gather

router = APIRouter()


# Same rules as the Watchlist page (BUCKETS in front/src/app/investing/picking/page.tsx).
_BUCKET_RULES = {
    "etf_reit_fund": {"title": "ETF / REIT / Fund", "target": 40.0, "max": 5},
    "value_blue_chips": {"title": "Value / Blue chips", "target": 40.0, "max": 10},
}


Zone = Literal["strong", "may", "above", "unset"]


Room = Literal["room", "full", "unknown"]


BuyVerdict = Literal["buy", "buy_partial", "wait_price", "no_room", "avoid"]


CompanyHealth = Literal["strong", "solid", "mixed", "weak"]


class StockFit(BaseModel):
    """The checks that are arithmetic, not opinion: worked out here, shown as is, and given to the model."""

    ticker: str
    price: float | None = None
    zone: Zone = "unset"
    strong_buy: float | None = None
    may_buy: float | None = None
    on_watchlist: bool = False
    owned: bool = False
    shares: float = 0.0
    value: float = 0.0
    weight: float | None = None  # % of invested money, as on the Portfolio page
    target_weight: float | None = None
    room: Room = "unknown"
    room_basis: Literal["target", "bucket", "none"] = "none"
    full_reason: Literal["target", "bucket_weight", "bucket_positions"] | None = None
    room_usd: float | None = None  # how much more fits once the cash is invested too
    cash: float | None = None
    max_buy_usd: float | None = None  # room, capped by the cash
    max_buy_shares: int | None = None
    bucket: str | None = None
    bucket_weight: float | None = None
    bucket_target: float | None = None
    bucket_positions: int | None = None
    bucket_max: int | None = None
    sector: str | None = None
    sector_weight: float | None = None
    stale_data: bool = False  # cash and positions are the saved copy because the broker didn't answer


def compute_fit(
    ticker: str,
    price: float | None,
    row: dict[str, Any] | None,
    positions: list[dict[str, Any]],
    target_weight: float | None,
    cash: float | None,
    sector: str | None = None,
) -> StockFit:
    """`positions`: {"ticker", "value", "shares", "bucket", "industry", "sector"} at live prices. `row`: the watchlist row, if any."""
    strong, may = _num(row["strong_buy_until"]) if row else None, _num(row["may_buy_until"]) if row else None
    zone: Zone = "unset"
    if price and (strong or may):
        zone = "strong" if strong and price <= strong else "may" if may and price <= may else "above"

    invested = sum(p["value"] for p in positions)
    account = invested + (cash or 0.0)
    mine = [p for p in positions if p["ticker"] == ticker]
    value = sum(p["value"] for p in mine)
    owned = bool(mine)
    weight = value / invested * 100 if invested else None
    target = target_weight if target_weight and target_weight > 0 else None

    bucket = row["bucket"] if row and row.get("bucket") in _BUCKET_RULES else None
    if bucket is None and owned:
        bucket = mine[0].get("bucket") if mine[0].get("bucket") in _BUCKET_RULES else None
    rule = _BUCKET_RULES.get(bucket or "")

    bucket_value: float | None = None
    bucket_tickers: set[str] = set()
    if rule:
        in_bucket = [p for p in positions if p.get("bucket") == bucket]
        bucket_tickers = {p["ticker"] for p in in_bucket}
        bucket_value = sum(p["value"] for p in in_bucket)

    room: Room = "unknown"
    basis: Literal["target", "bucket", "none"] = "none"
    reason: Literal["target", "bucket_weight", "bucket_positions"] | None = None
    room_usd: float | None = None
    if account > 0 and target is not None:
        basis = "target"
        room_usd = target / 100 * account - value
        # At or over target as the Portfolio page shows it is full, however much cash is waiting.
        room = "full" if (weight or 0.0) >= target else "room"
        reason = "target" if room == "full" else None
    elif account > 0 and rule and bucket_value is not None:
        basis = "bucket"
        room_usd = rule["target"] / 100 * account - bucket_value
        no_slot = not owned and len(bucket_tickers) >= rule["max"]
        over = invested > 0 and bucket_value / invested * 100 >= rule["target"]
        room = "full" if no_slot or over else "room"
        reason = "bucket_positions" if no_slot else "bucket_weight" if room == "full" else None

    max_buy: float | None = None
    if room == "room" and room_usd is not None:
        max_buy = min(room_usd, cash) if cash is not None else room_usd

    sector_weight = None
    if sector and invested:
        sector_weight = sum(p["value"] for p in positions if p.get("sector") == sector) / invested * 100

    return StockFit(
        ticker=ticker,
        price=price,
        zone=zone,
        strong_buy=strong,
        may_buy=may,
        on_watchlist=row is not None,
        owned=owned,
        shares=sum(p.get("shares") or 0.0 for p in mine),
        value=round(value, 2),
        weight=round(weight, 2) if weight is not None else None,
        target_weight=target,
        room=room,
        room_basis=basis,
        full_reason=reason,
        room_usd=round(room_usd, 2) if room_usd is not None else None,
        cash=round(cash, 2) if cash is not None else None,
        max_buy_usd=round(max_buy, 2) if max_buy is not None else None,
        max_buy_shares=int(max_buy // price) if max_buy is not None and price else None,
        bucket=bucket,
        bucket_weight=round(bucket_value / invested * 100, 2) if bucket_value is not None and invested else None,
        bucket_target=rule["target"] if rule else None,
        bucket_positions=len(bucket_tickers) if rule else None,
        bucket_max=rule["max"] if rule else None,
        sector=sector,
        sector_weight=round(sector_weight, 2) if sector_weight is not None else None,
    )


def _stock_fit(db: DbFactory, user: UserResponse, ticker: str, detail: StockDetail | None, source_for: BrokerSource) -> StockFit:
    """The fit at live prices. Without any holdings there's simply nothing to compare with."""
    picking = using(db, _one, "SELECT rows FROM investing_picking WHERE user_id = %s", (user.id,))
    rows = [_normalize_stored_picking_row(r) for r in (picking[0] if picking and isinstance(picking[0], list) else []) if isinstance(r, dict)]
    row = next((r for r in rows if r["ticker"].strip().upper() == ticker), None)
    bucket_of = {r["ticker"].strip().upper(): r["bucket"] for r in rows}

    by_ticker = {str(h.get("ticker", "")).strip().upper(): h for h in _account_holdings(db, user, source_for)}
    # A target can be set on a saved row before you own the stock, and the broker lists only what you own.
    stored = using(db, _one, "SELECT holdings FROM investing_holdings WHERE user_id = %s", (user.id,))
    saved = {str(h.get("ticker", "")).strip().upper(): h for h in (stored[0] if stored and isinstance(stored[0], list) else []) if isinstance(h, dict)}
    target = _num(by_ticker.get(ticker, {}).get("targetWeight")) or _num(saved.get(ticker, {}).get("targetWeight"))

    positions: list[dict[str, Any]] = []
    cash: float | None = None
    stale = False
    try:
        facts, _, _ = _gather_portfolio(db, user, source_for)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise
    else:
        cash = _num(facts["account"]["cash"]) or 0.0
        stale = bool(facts["broker_data_unavailable"])
        for p in facts["positions"]:
            held = by_ticker.get(p["ticker"], {})
            industry = str(held.get("industry") or "")
            positions.append({
                "ticker": p["ticker"],
                "value": _num(p["value"]) or 0.0,
                "shares": float(held.get("shares") or 0),
                "industry": industry,
                "sector": p["sector"],
                # As on the Watchlist page: a watchlist row decides, otherwise funds count as ETF / REIT / Fund.
                "bucket": bucket_of.get(p["ticker"]) or ("etf_reit_fund" if industry.strip().upper().startswith("ETF") else None),
            })

    price = _num(_enrich_picking_rows([{"ticker": ticker}])[0]["current_price"])
    if price is None and detail:
        price = detail.price
    sector = next((p["sector"] for p in positions if p["ticker"] == ticker), None) or (detail.profile.sector if detail else None) or None
    fit = compute_fit(ticker, price, row, positions, target, cash, sector)
    fit.stale_data = stale
    return fit


class StockReview(BaseModel):
    """What Gemini returns for the stock page, and what's stored."""

    verdict: BuyVerdict = Field(description="Should this investor buy today, at today's price, with their portfolio?")
    confidence: Confidence
    headline: str = Field(description="One sentence: the decision and the main reason.")
    company_health: CompanyHealth = Field(description="State of the business right now, regardless of the share price.")
    company_state: str = Field(description="3-5 sentences: how the business is doing now: growth, margins, cash, debt, recent events.")
    valuation: str = Field(description="1-3 sentences: is today's price expensive for this business, using the multiples, yields and analyst targets given.")
    price_check: str = Field(description="1-2 sentences: is the investor's own buy level sensible for this company, and how today's price compares with it.")
    portfolio_check: str = Field(description="1-3 sentences: does this fit the portfolio now: room to target or bucket, cash available, concentration.")
    strengths: list[str] = Field(description="2-4 short bullet points.")
    risks: list[str] = Field(description="2-4 short bullet points.")
    action: str = Field(description="One concrete step: how much to buy and up to what price, or the price or event to wait for.")
    change_mind: str = Field(description="One sentence: what would change this decision.")

    @field_validator("headline", "company_state", "valuation", "price_check", "portfolio_check", "action", "change_mind")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        return StockAnalysis._not_blank(v)

    @field_validator("strengths", "risks")
    @classmethod
    def _bullets(cls, v: list[str]) -> list[str]:
        return StockAnalysis._bullets(v)

    @field_validator("headline", "company_state", "action")
    @classmethod
    def _language(cls, v: str, info: ValidationInfo) -> str:
        return StockAnalysis._language(v, info)

    @field_validator("verdict")
    @classmethod
    def _buy_needs_price_and_room(cls, v: str, info: ValidationInfo) -> str:
        # The investor's own rules are not the model's to overrule: it may refuse a buy they allow, never the reverse.
        if v in ("buy", "buy_partial"):
            ctx = info.context or {}
            if ctx.get("zone") == "above":
                raise ValueError("today's price is above the investor's buy levels: use wait_price (or avoid)")
            if ctx.get("room") == "full":
                raise ValueError("the portfolio has no room for this stock: use no_room (or avoid)")
        return v


class StockReviewResponse(BaseModel):
    ticker: str
    review: StockReview
    model: str
    lang: str
    fit: StockFit  # the checks as they were when the review was made
    created_at: str


def _review_key(ticker: str) -> str:
    # Next to the Watchlist's shorter per-ticker analysis; "@" can't start a ticker.
    return f"@REVIEW:{ticker}"


_ESTIMATE_PERIODS = {"0q": "current quarter", "+1q": "next quarter", "0y": "current fiscal year", "+1y": "next fiscal year"}


def _company_facts(d: StockDetail) -> dict[str, Any]:
    """The company's numbers, pre-formatted so they're quoted faithfully."""
    s, cur = d.stats, d.financial_currency
    sold = sum(t.value or 0 for t in d.insiders if t.kind == "sell")
    bought = sum(t.value or 0 for t in d.insiders if t.kind == "buy")

    def money(points: list[Any]) -> dict[str, Any]:
        return {p.period: _money(p.value, cur) for p in points}

    def reported(f: Any) -> dict[str, Any] | None:
        if not f.revenue:
            return None
        return {
            "revenue": money(f.revenue),
            "net_income": money(f.net_income),
            "free_cash_flow": money(f.fcf),
            "eps": {p.period: f"{p.value:.2f}" for p in f.eps},
        }

    return {
        "is_fund": d.is_fund,
        "sector": d.profile.sector or None,
        "industry": d.profile.industry or None,
        "description": d.profile.summary[:800] or None,
        "next_earnings": d.earnings_date,
        "next_earnings_date_is_estimate": d.earnings_date_estimated if d.earnings_date else None,
        "market_cap": _money(s.market_cap, d.currency),
        "valuation": {
            "pe": _ratio(s.pe),
            "forward_pe": _ratio(s.forward_pe),
            "peg": _ratio(s.peg),
            "price_to_sales": _ratio(s.price_to_sales),
            "ev_to_ebitda": _ratio(s.ev_ebitda),
            "free_cash_flow_yield": _percent_text(s.fcf_yield),
            "free_cash_flow_yield_after_stock_comp": _percent_text(s.fcf_yield_after_sbc),
        },
        "profitability": {
            "gross_margin": _percent_text(s.gross_margin),
            "operating_margin": _percent_text(s.operating_margin),
            "profit_margin": _percent_text(s.profit_margin),
            "return_on_equity": _percent_text(s.return_on_equity),
            "revenue_growth_latest_quarter_yoy": _percent_text(s.revenue_growth, True),
            "earnings_growth_latest_quarter_yoy": _percent_text(s.earnings_growth, True),
        },
        "balance_sheet": {
            "cash": _money(s.cash, cur),
            "debt": _money(s.debt, cur),
            # Named by its sign, so the text never reads "net debt of -$37B".
            "net_cash": _money(s.net_cash, cur) if s.net_cash is not None and s.net_cash >= 0 else None,
            "net_debt": _money(-s.net_cash, cur) if s.net_cash is not None and s.net_cash < 0 else None,
        },
        "income": {"dividend_yield": _percent_text(s.div_yield), "payout_ratio": _percent_text(s.payout_ratio), "expense_ratio": _percent_text(s.expense_ratio)},
        "price_context": {
            "beta": f"{s.beta:.2f}" if s.beta is not None else None,
            "high_52w": _money(s.high_52w, d.currency),
            "low_52w": _money(s.low_52w, d.currency),
            "avg_50_day": _money(s.ma_50, d.currency),
            "avg_200_day": _money(s.ma_200, d.currency),
        },
        "analysts": {
            "count": s.analysts,
            "mean_recommendation_1_strong_buy_to_5_sell": f"{s.recommendation:.2f}" if s.recommendation is not None else None,
            "target_mean": _money(s.target_mean, d.currency),
            "target_low": _money(s.target_low, d.currency),
            "target_high": _money(s.target_high, d.currency),
            "upside_to_mean_target": _pct(s.target_mean, d.price),
            "estimates": [
                {
                    "period": _ESTIMATE_PERIODS[e.period],
                    "eps": f"{e.eps_avg:.2f}" if e.eps_avg is not None else None,
                    "eps_growth": _percent_text(e.eps_growth, True),
                    "revenue": _money(e.revenue_avg, cur),
                }
                for e in d.estimates
            ] or None,
        },
        "reported_quarters": reported(d.quarterly),
        "reported_years": reported(d.annual),
        "insiders_last_12_months": {"sold": _money(sold) or "$0", "bought": _money(bought) or "$0", "trades": len(d.insiders)} if d.insiders else None,
    }


_ZONE_TEXT = {
    "strong": "inside the strong-buy zone",
    "may": "inside the may-buy zone",
    "above": "above both buy levels",
    "unset": "the investor has set no buy levels",
}


_FULL_TEXT = {
    "target": "already at or over the target weight",
    "bucket_weight": "the bucket is at or over its target share",
    "bucket_positions": "the bucket already has its maximum number of positions",
}


def _fit_facts(f: StockFit) -> dict[str, Any]:
    room = (
        "there is room" if f.room == "room"
        else _FULL_TEXT.get(f.full_reason or "", "no room") if f.room == "full"
        else "unknown: no target weight or bucket is set"
    )
    return {
        "price_vs_your_levels": _ZONE_TEXT[f.zone],
        "room_in_portfolio": room,
        "room_measured_against": {"target": "this stock's target weight", "bucket": "the bucket's target share", "none": None}[f.room_basis],
        "room_amount": _money(f.room_usd) if f.room == "room" else None,
        "cash_available": _money(f.cash) if f.cash else "$0.00" if f.cash is not None else None,
        "most_you_can_buy_now": _money(f.max_buy_usd),
        "most_whole_shares_you_can_buy_now": f.max_buy_shares,
        "bucket": _BUCKET_RULES[f.bucket]["title"] if f.bucket else None,
        "bucket_share_now": f"{f.bucket_weight:.1f}%" if f.bucket_weight is not None else None,
        "bucket_target_share": f"{f.bucket_target:.0f}%" if f.bucket_target is not None else None,
        "bucket_positions": f"{f.bucket_positions} of max {f.bucket_max}" if f.bucket_positions is not None else None,
        "sector_share_of_portfolio": f"{f.sector_weight:.1f}%" if f.sector_weight is not None else None,
    }


_REVIEW_SYSTEM = """You are a careful equity analyst helping one private long-term investor decide whether
to buy a stock today. Answer three questions: is the business healthy right now, is today's price good
(against the investor's own buy levels and against the valuation), and does it fit their portfolio. The
investor's buy levels and portfolio limits are their rules: a price above their levels or a full position
means no buy today, however good the company. Their price being reached is not enough either: when the
business has deteriorated, say so and advise against buying. Use only the data given: when something is
missing, say so instead of guessing, and never invent figures, events or dates. All figures are already
computed; reuse them rather than recalculating. Be direct and specific; no generic filler. This is
decision support, not financial advice."""


def _review_prompt(ticker: str, facts: dict[str, Any], headlines: list[str], lang: str) -> str:
    language = "Ukrainian" if lang == "uk" else "English"
    news = "\n".join(f"- {h}" for h in headlines) or "(no recent headlines)"
    return f"""Should this investor buy {ticker} today?

## Data (JSON)
{json.dumps(facts, ensure_ascii=False, indent=1, default=str)}

## Recent headlines
{news}

## Rules
- Write every text field in {language}; keep tickers as they are.
- Quote figures exactly as they appear in the data (e.g. "$564.00", "+10.6%"); don't round or restate them.
- Never show data field names; say "your strong-buy level", "your may-buy level", "your target weight".
- verdict:
  buy = the business is sound, the price is within the investor's levels and there is room and cash;
  buy_partial = buy only part now (a may-buy rather than strong-buy price, little room or cash, or earnings close);
  wait_price = a good business, but today's price is above the investor's levels (name the price to wait for);
  no_room = fine business and price, but the portfolio has no room for more;
  avoid = the business or the risk is the problem, whatever the price.
- Use `fit` for the price and room checks and don't contradict it. If the investor has no buy levels or the
  room is unknown, say what's missing and judge the price from the valuation alone.
- When cash is $0.00 and a buy makes sense, say it's for the next deposit.
- action: use the most they can buy now from `fit` as the ceiling; never suggest more.
- For a fund, judge its holdings' theme, cost and fit instead of company financials.
- Reported figures are dated by the last day of the period; recent news may be newer than them.
- If broker_data_unavailable is true, the broker didn't answer and the account figures are an older saved copy: say so in
  the portfolio_check and be careful with anything that depends on current cash or positions."""


async def _build_review(
    llm: LLMClient,
    db: DbFactory,
    user: UserResponse,
    sym: str,
    lang: str,
    source_for: BrokerSource,
) -> dict[str, Any]:
    detail = await run_in_threadpool(fetch_detail, sym)
    fit = await run_in_threadpool(_stock_fit, db, user, sym, detail, source_for)
    facts, _ = await run_in_threadpool(_gather, db, user, sym, source_for, fit.weight)
    if detail:
        facts["company"] = _company_facts(detail)
    facts["fit"] = _fit_facts(fit)
    facts["broker_data_unavailable"] = facts["broker_data_unavailable"] or fit.stale_data or None
    news = await run_in_threadpool(get_news, ticker=sym, user=user)
    headlines = [f"{(n.published or '')[:10]} {n.title}".strip() for n in news.items[:8]]
    result = await _run(
        llm,
        _review_prompt(sym, facts, headlines, lang),
        StockReview,
        label=f"{sym} review",
        context={"lang": lang, "zone": fit.zone, "room": fit.room},
        system=_REVIEW_SYSTEM,
    )
    return {"ticker": sym, "review": result.value.model_dump(), "model": result.model, "lang": lang, "fit": fit.model_dump()}


@router.get("/{ticker}/fit", response_model=StockFit)
def get_stock_fit(
    ticker: Annotated[str, _TICKER],
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
    source_for: Annotated[BrokerSource, Depends(get_broker_source)],
):
    sym = ticker.upper()
    return _stock_fit(db, user, sym, fetch_detail(sym), source_for)


@router.get("/{ticker}/review", response_model=StockReviewResponse | None)
def get_stock_review(
    ticker: Annotated[str, _TICKER],
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    """The last saved review for the stock page, or null."""
    saved = _load(conn, user.id, _review_key(ticker.upper()))
    if not saved:
        return None
    try:
        return StockReviewResponse(**saved[0], created_at=saved[1])
    except Exception:  # stored with an older shape
        return None


@router.post("/{ticker}/review", response_model=StockReviewResponse)
async def review_stock(
    ticker: Annotated[str, _TICKER],
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
    llm: Annotated[LLMClient | None, Depends(get_llm)],
    source_for: Annotated[BrokerSource, Depends(get_broker_source)],
    lang: Annotated[Literal["en", "uk"], Query()] = "en",
):
    if llm is None:
        raise HTTPException(status_code=503, detail="AI analysis is not configured: set GEMINI_API_KEY in back/.env")
    sym = ticker.upper()
    data = await _build_review(llm, db, user, sym, lang, source_for)
    created_at = await run_in_threadpool(using, db, _save, user.id, _review_key(sym), data)
    return StockReviewResponse(**data, created_at=created_at)
