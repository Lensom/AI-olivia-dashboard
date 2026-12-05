"""AI review of the whole portfolio: every holding at live prices, cash, deposits, realized gains, dividends,
target weights, what the funds hold, and the watchlist's buy zones."""

from __future__ import annotations

import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from psycopg import Connection
from pydantic import BaseModel, Field, ValidationInfo, field_validator, model_validator

from app.auth.router import Db, DbFactory, get_conn, get_current_user, using
from app.auth.schemas import UserResponse
from app.investing.router import (
    _enrich_picking_rows,
    _normalize_stored_picking_row,
    _parse_num,
    get_activities,
    get_broker,
    get_broker_source,
    get_holdings,
    get_rates,
    get_refills,
)
from app.investing.stock import fetch_detail
from app.investing.watchlist import _fetch_snapshot
from app.llm.client import LLMClient
from app.investing.analysis_common import (
    BrokerSource,
    Confidence,
    _NOTES_LIMIT,
    _from_saved_copy,
    _load,
    _money,
    _num,
    _one,
    _pct,
    _percent_text,
    _plain,
    _ratio,
    _run,
    _save,
    _usd,
    get_llm,
)
from app.investing.analysis_ticker import StockAnalysis

router = APIRouter()


# Stored in investing_ai_analyses next to the per-ticker rows; "@" can't start a ticker.
_PORTFOLIO_KEY = "@PORTFOLIO"


Health = Literal["strong", "good", "needs_attention", "at_risk"]


PortfolioMove = Literal["buy", "add", "hold", "trim", "sell", "rebalance", "watch"]


class PortfolioAction(BaseModel):
    action: PortfolioMove
    ticker: str = Field(description="Ticker from the data this step is about, or empty for the whole portfolio.")
    detail: str = Field(description="What to do and why, in one or two sentences, with the figures that justify it.")

    @field_validator("detail")
    @classmethod
    def _detail(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("must not be empty")
        return v.strip()

    @field_validator("ticker")
    @classmethod
    def _known_ticker(cls, v: str, info: ValidationInfo) -> str:
        # Only tickers the investor holds or watches: no invented picks.
        v = v.strip().upper()
        known = (info.context or {}).get("tickers")
        if v and known is not None and v not in known:
            raise ValueError(f"{v} is not in the portfolio or watchlist; use one of {sorted(known)} or leave it empty")
        return v


AdviceKind = Literal["remove", "reduce", "add", "replace", "keep"]


def _no_field_names(v: str) -> str:
    """The prompt forbids showing data field names, and the model still slips: send those back for a repair."""
    found = re.search(r"\b[a-z0-9]+(?:_[a-z0-9]+)+\b", v)
    if found:
        raise ValueError(f"replace the data field name {found.group(0)} with plain words")
    return v


class PortfolioAdvice(BaseModel):
    """A judgement on what belongs in the portfolio, as opposed to the ordered next steps."""

    action: AdviceKind
    ticker: str = Field(description="The holding or watchlist ticker this is about.")
    related_ticker: str = Field(description="The fund it overlaps with, or what to replace it with; a ticker from the data, or empty.")
    reason: str = Field(description="Why, in one or two sentences, with the figures that prove it.")

    @field_validator("ticker", "related_ticker")
    @classmethod
    def _known(cls, v: str, info: ValidationInfo) -> str:
        return PortfolioAction._known_ticker(v, info)

    @field_validator("reason")
    @classmethod
    def _reason(cls, v: str, info: ValidationInfo) -> str:
        return _no_field_names(StockAnalysis._language(StockAnalysis._not_blank(v), info))

    @model_validator(mode="after")
    def _about_something_real(self, info: ValidationInfo) -> PortfolioAdvice:
        if not self.ticker:
            raise ValueError("advice must name a ticker")
        owned = (info.context or {}).get("owned")
        if owned is not None and self.action != "add" and self.ticker not in owned:
            raise ValueError(f"{self.ticker} isn't held, so it can't be removed, reduced, replaced or kept")
        return self


class PortfolioQuestion(BaseModel):
    question: str = Field(description="A specific question this investor should think about.")
    answer: str = Field(description="Your answer to it, in one to three sentences, with the figures behind it.")

    @field_validator("question", "answer")
    @classmethod
    def _text(cls, v: str, info: ValidationInfo) -> str:
        return _no_field_names(StockAnalysis._language(StockAnalysis._not_blank(v), info))


class PortfolioAnalysis(BaseModel):
    """What Gemini returns for the whole portfolio, and what's stored."""

    health: Health = Field(description="Overall state of the portfolio for a long-term investor.")
    confidence: Confidence
    headline: str = Field(description="One sentence: the overall picture and the most important issue.")
    summary: str = Field(description="3-5 sentences: what the portfolio is, how it's doing, what matters most now.")
    diversification: str = Field(description="Concentration, sector and fund vs single-stock mix, drift from target weights.")
    performance: str = Field(description="Returns vs money deposited and vs cost, realized gains, dividends and income.")
    valuation_risk: str = Field(description="Valuation level, how stretched the holdings are, and the main risk exposures.")
    strengths: list[str] = Field(description="2-4 short bullet points.")
    risks: list[str] = Field(description="2-4 short bullet points.")
    actions: list[PortfolioAction] = Field(description="2-6 concrete steps, most important first.")
    cash_plan: str = Field(description="How to use the available cash and the next deposits: which holdings or watchlist stocks, and at what prices.")
    advice: list[PortfolioAdvice] = Field(description="What to remove, reduce, add, replace or deliberately keep, and why. Empty if nothing should change.")
    questions: list[PortfolioQuestion] = Field(description="2-4 questions worth thinking about, each with your answer.")

    @field_validator("headline", "summary", "diversification", "performance", "valuation_risk", "cash_plan")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        return StockAnalysis._not_blank(v)

    @field_validator("strengths", "risks")
    @classmethod
    def _bullets(cls, v: list[str]) -> list[str]:
        return StockAnalysis._bullets(v)

    @field_validator("headline", "summary", "cash_plan")
    @classmethod
    def _language(cls, v: str, info: ValidationInfo) -> str:
        return StockAnalysis._language(v, info)

    @field_validator("actions")
    @classmethod
    def _actions(cls, v: list[PortfolioAction]) -> list[PortfolioAction]:
        if not 1 <= len(v) <= 6:
            raise ValueError("give 2-6 actions")
        return v

    @field_validator("advice")
    @classmethod
    def _advice(cls, v: list[PortfolioAdvice]) -> list[PortfolioAdvice]:
        if len(v) > 8:
            raise ValueError("give at most 8 pieces of advice, the most important ones")
        return v

    @field_validator("questions")
    @classmethod
    def _questions(cls, v: list[PortfolioQuestion], info: ValidationInfo) -> list[PortfolioQuestion]:
        # A fresh answer must have them (context is set); reviews saved before they existed stay readable.
        if len(v) > 5 or (info.context and not v):
            raise ValueError("give 2-4 questions")
        return v


class PortfolioAnalysisResponse(BaseModel):
    analysis: PortfolioAnalysis
    model: str
    lang: str
    account_value: float | None = None  # positions + cash when the review was made
    stale_data: bool = False  # made from the saved copy because the broker didn't answer
    created_at: str


def _dmy_ts(text: str) -> float | None:
    """Unix time of a "DD.MM.YYYY" date."""
    m = re.match(r"\s*(\d{1,2})\.(\d{1,2})\.(\d{4})", text or "")
    if not m:
        return None
    try:
        return datetime(int(m.group(3)), int(m.group(2)), int(m.group(1))).timestamp()
    except ValueError:
        return None


def _signed_usd(v: float) -> str:
    return f"{'+' if v >= 0 else '−'}${abs(v):,.2f}"


def _gather_portfolio(db: DbFactory, user: UserResponse, source_for: BrokerSource) -> tuple[dict[str, Any], float, set[str]]:
    """The whole account at live prices, with every ratio worked out here. Returns (facts, account value, known tickers)."""
    held = get_holdings(user, db, source_for)
    holdings = [h for h in (x.model_dump() for x in held.holdings) if str(h.get("ticker", "")).strip() and float(h.get("shares") or 0) > 0]
    if not holdings:
        raise HTTPException(status_code=404, detail="No holdings yet — add them on the Portfolio tab")

    picking = using(db, _one, "SELECT rows FROM investing_picking WHERE user_id = %s", (user.id,))
    watch = [_normalize_stored_picking_row(r) for r in (picking[0] if picking and isinstance(picking[0], list) else []) if isinstance(r, dict)]
    owned = list(dict.fromkeys(str(h["ticker"]).strip().upper() for h in holdings))
    tickers = list(dict.fromkeys([*owned, *(r["ticker"].strip().upper() for r in watch if r["ticker"].strip())]))

    quotes = {r["ticker"].strip().upper(): r for r in _enrich_picking_rows([{"ticker": t} for t in tickers])}
    with ThreadPoolExecutor(max_workers=10) as pool:
        snaps = dict(zip(owned, pool.map(_fetch_snapshot, owned)))

    positions: list[dict[str, Any]] = []
    for h in holdings:
        t = str(h["ticker"]).strip().upper()
        shares = float(h.get("shares") or 0)
        price = _num(quotes.get(t, {}).get("current_price")) or _num(h.get("marketPrice")) or 0.0
        snap = snaps.get(t)
        positions.append({
            "ticker": t,
            "name": h.get("name") or (snap.name if snap else ""),
            "kind": "fund" if snap and snap.is_fund else "stock",
            "sector": (snap.sector if snap and snap.sector else "") or str(h.get("industry") or "").strip() or "Unclassified",
            "value": shares * price,
            "cost": shares * (_num(h.get("avgBuyPrice")) or 0.0),
            "price": price,
            "day": _num(quotes.get(t, {}).get("day_change_pct")),
            "target": _num(h.get("targetWeight")),
            "snap": snap,
        })
    positions.sort(key=lambda p: -p["value"])
    invested = sum(p["value"] for p in positions)
    cost = sum(p["cost"] for p in positions)

    broker = get_broker(user, db, source_for)
    to_usd = get_rates(user=user).to_usd
    cash = sum(_parse_num(c.amount) * to_usd.get((c.currency or "USD").strip().upper(), 0.0) for c in broker.cash)
    year_ago = datetime.now().timestamp() - 365 * 86400
    dividends_12m = sum(d.amount_usd for d in broker.dividends if (ts := _dmy_ts(d.date)) and ts >= year_ago)

    refills = get_refills(user, db, source_for)
    deposited = sum(_parse_num(r.amount) for r in refills.rows)

    activities = get_activities(user, db, source_for)
    summary = activities.yearly_summary
    realized = sum(_parse_num(y.sales_pnl) for y in summary)
    fees = sum(_parse_num(y.purchases_commission) + _parse_num(y.sales_commission) for y in summary)

    notes = using(db, _one, "SELECT notes FROM investing_notes WHERE user_id = %s", (user.id,))
    account = invested + cash

    def weight(v: float) -> float:
        return v / invested * 100 if invested else 0.0

    sectors: dict[str, float] = {}
    for p in positions:
        sectors[p["sector"]] = sectors.get(p["sector"], 0.0) + weight(p["value"])
    stocks = [p for p in positions if p["kind"] == "stock"]

    def weighted(attr: str, items: list[dict[str, Any]]) -> float | None:
        """Value-weighted average of a snapshot field; None when under half of the value has it."""
        pairs = [(getattr(p["snap"], attr), p["value"]) for p in items if p["snap"] and getattr(p["snap"], attr) is not None]
        covered = sum(v for _, v in pairs)
        return sum(x * v for x, v in pairs) / covered if pairs and covered >= sum(p["value"] for p in items) * 0.5 else None

    fwd_pe = weighted("forward_pe", stocks)
    div_yield = weighted("div_yield", positions)
    day_move = sum(p["value"] - p["value"] / (1 + p["day"] / 100) for p in positions if p["day"] is not None)

    def position_facts(p: dict[str, Any]) -> dict[str, Any]:
        s = p["snap"]
        w = weight(p["value"])
        return {
            "ticker": p["ticker"],
            "name": p["name"],
            "kind": p["kind"],
            "sector": p["sector"],
            "value": _usd(p["value"]),
            "weight": f"{w:.1f}%",
            "target_weight": f"{p['target']:.1f}%" if p["target"] else None,
            "drift_from_target": f"{w - p['target']:+.1f} pp" if p["target"] else None,
            "return_on_cost": _pct(p["value"], p["cost"]),
            "today": f"{p['day']:+.2f}%" if p["day"] is not None else None,
            "pe": s.pe if s else None,
            "forward_pe": s.forward_pe if s else None,
            "div_yield": f"{s.div_yield:.2f}%" if s and s.div_yield is not None else None,
            "perf_1y": f"{s.perf['1Y']:+.1f}%" if s and "1Y" in s.perf else None,
            "from_52w_high": _pct(p["price"], s.high_52w) if s else None,
            "analyst_target_upside": _pct(s.target_price, p["price"]) if s and s.target_price else None,
            "expense_ratio": f"{s.expense:.2f}%" if s and s.expense is not None else None,
        }

    watchlist: list[dict[str, Any]] = []
    for r in watch:
        t = r["ticker"].strip().upper()
        price = _num(quotes.get(t, {}).get("current_price"))
        strong, may = _num(r["strong_buy_until"]), _num(r["may_buy_until"])
        if not t or not (strong or may):
            continue
        zone = (
            "in strong buy zone" if price and strong and price <= strong
            else "in may buy zone" if price and may and price <= may
            else "above buy zones"
        )
        watchlist.append({
            "ticker": t,
            "owned": t in owned,
            "price": _usd(price),
            "strong_buy_until": _usd(strong),
            "may_buy_until": _usd(may),
            "now": zone,
            "price_vs_may_buy": _pct(price, may),
            "price_goal_5y": _usd(_num(r["price_goal_5y"])),
        })

    facts = {
        "account": {
            "account_value": _usd(account),
            "invested_in_positions": _usd(invested),
            "cash": _usd(cash) or "$0.00",
            "cash_share": f"{cash / account * 100:.1f}%" if account else None,
            "money_deposited_total": _usd(deposited),
            "gain_vs_deposits": f"{_signed_usd(account - deposited)} ({_pct(account, deposited)})" if deposited else None,
            "unrealized_gain_vs_cost": f"{_signed_usd(invested - cost)} ({_pct(invested, cost)})" if cost else None,
            "account_change_today": _signed_usd(day_move),
            "realized_gains_from_sales": _signed_usd(realized),
            "fees_paid": _usd(fees) or "$0.00",
            "dividends_last_12_months": _usd(dividends_12m) or "$0.00" if broker.dividends else None,
        },
        "shape": {
            "positions": len(positions),
            "funds_share": f"{sum(weight(p['value']) for p in positions if p['kind'] == 'fund'):.1f}%",
            "largest_position": f"{positions[0]['ticker']} {weight(positions[0]['value']):.1f}%",
            "top_3_share": f"{sum(weight(p['value']) for p in positions[:3]):.1f}%",
            "sectors": {k: f"{v:.1f}%" for k, v in sorted(sectors.items(), key=lambda kv: -kv[1])},
            "weighted_forward_pe_of_stocks": f"{fwd_pe:.1f}" if fwd_pe else None,
            "weighted_dividend_yield": f"{div_yield:.2f}%" if div_yield is not None else None,
            "in_profit": sum(1 for p in positions if p["value"] > p["cost"]),
            "in_loss": sum(1 for p in positions if p["value"] < p["cost"]),
        },
        "positions": [position_facts(p) for p in positions],
        "watchlist_buy_zones": watchlist or None,
        "general_investing_notes": _plain(notes[0])[:_NOTES_LIMIT] if notes and notes[0] else None,
        "broker_data_unavailable": _from_saved_copy(user, source_for, held, broker, refills, activities) or None,
    }
    return facts, account, set(tickers)


def fund_overlaps(funds: dict[str, list[Any]]) -> list[dict[str, Any]]:
    """Each pair of funds sharing top positions, biggest overlap first. Only top positions are published, so it's a minimum."""
    pairs: list[tuple[float, dict[str, Any]]] = []
    names = sorted(funds)
    for i, a in enumerate(names):
        weights = {h.symbol: h.weight for h in funds[a]}
        for b in names[i + 1:]:
            shared = sorted(((min(weights[h.symbol], h.weight), h.symbol) for h in funds[b] if h.symbol in weights), reverse=True)
            if shared:
                total = sum(w for w, _ in shared)
                pairs.append((total, {
                    "funds": [a, b],
                    "shared_top_positions": [s for _, s in shared],
                    "minimum_overlap": f"{total:.1f}%",
                }))
    return [p for _, p in sorted(pairs, key=lambda x: -x[0])]


def stocks_inside_funds(stocks: set[str], funds: dict[str, list[Any]]) -> dict[str, list[str]]:
    """Stocks held directly that the funds also hold: ticker → ["QQQM 8.2%", …]."""
    found: dict[str, list[str]] = {}
    for fund, holdings in sorted(funds.items()):
        for h in holdings:
            if h.symbol in stocks:
                found.setdefault(h.symbol, []).append(f"{fund} {h.weight:.1f}%")
    return found


def _portfolio_insights(positions: list[dict[str, Any]]) -> dict[str, Any]:
    """The evidence for advice on single holdings: how each business is doing and what the funds really hold."""
    tickers = list(dict.fromkeys(p["ticker"] for p in positions))
    with ThreadPoolExecutor(max_workers=5) as pool:
        details = dict(zip(tickers, pool.map(fetch_detail, tickers)))
    funds = {t: d.fund_holdings for t, d in details.items() if d and d.is_fund and d.fund_holdings}
    stocks = {t for t, d in details.items() if d and not d.is_fund}

    quality: dict[str, Any] = {}
    for t in sorted(stocks):
        s, cur = details[t].stats, details[t].financial_currency
        quality[t] = {
            "revenue_growth_yoy": _percent_text(s.revenue_growth, True),
            "earnings_growth_yoy": _percent_text(s.earnings_growth, True),
            "operating_margin": _percent_text(s.operating_margin),
            "profit_margin": _percent_text(s.profit_margin),
            "free_cash_flow_yield": _percent_text(s.fcf_yield),
            "net_cash": _money(s.net_cash, cur) if s.net_cash is not None and s.net_cash >= 0 else None,
            "net_debt": _money(-s.net_cash, cur) if s.net_cash is not None and s.net_cash < 0 else None,
            "peg": _ratio(s.peg),
            "analyst_mean_1_strong_buy_to_5_sell": f"{s.recommendation:.2f}" if s.recommendation is not None else None,
        }
    return {
        "stock_quality": quality or None,
        "fund_top_positions": {f: [f"{h.symbol} {h.weight:.1f}%" for h in hs] for f, hs in funds.items()} or None,
        "fund_overlap": fund_overlaps(funds) or None,
        "stocks_also_inside_your_funds": stocks_inside_funds(stocks, funds) or None,
    }


_PORTFOLIO_SYSTEM = """You are a careful portfolio analyst reviewing the whole brokerage account of one
private long-term investor. Judge it as a portfolio — diversification, concentration, drift from
the investor's own target weights, valuation, income, risk and how the cash is used — and call out
single holdings where they weaken it. Use only the data given: when something is missing, say so instead of guessing, and never
invent figures, events or dates. All figures are already computed; reuse them rather than
recalculating. Be direct and specific; no generic filler. This is decision support, not financial
advice."""


def _portfolio_prompt(facts: dict[str, Any], lang: str) -> str:
    language = "Ukrainian" if lang == "uk" else "English"
    return f"""Review this investor's portfolio.

## Data (JSON)
{json.dumps(facts, ensure_ascii=False, indent=1, default=str)}

## Rules
- Write every text field in {language}; keep tickers as they are.
- Quote figures exactly as they appear in the data (e.g. "$1,234.56", "+10.6%", "+2.1 pp"); don't round or restate them.
- Never show data field names; describe them in plain words.
- health: strong = well diversified, on target, sensible valuation; good = minor issues; needs_attention =
  clear concentration, drift or valuation issues to fix; at_risk = large concentration or losses that threaten the plan.
- diversification: name the largest positions and sectors, the fund vs single-stock mix, and the biggest drifts
  from target weights.
- actions: concrete steps, most important first; `ticker` must be one of the tickers in the data or empty.
  Prefer rebalancing through new money over selling when drift is moderate.
- cash_plan: say where the cash and next deposits should go — underweight holdings and watchlist stocks that
  are in a buy zone, with their prices; if nothing is in a buy zone, say what to wait for.
- advice: be blunt about what doesn't belong. remove = drop it; reduce = hold less; replace = swap it for
  `related_ticker`; add = a watchlist stock or holding to buy more of; keep = only for a position that looks
  cuttable but should stay. Every reason must cite evidence from the data: weak growth, margins or debt in
  stock_quality, a poor return or analyst view in positions, an overlap in fund_overlap or
  stocks_also_inside_your_funds, drift or a position too small to matter. Give no advice you can't back with data,
  and leave the list empty if nothing should change. Most important first. For an overlap, put the other fund in
  related_ticker and say which of the two to keep and why. Present an overlap as a minimum, in the language of the review (never the English
  words "at least"): only funds' top positions are known, so the true overlap is higher. Respect the investor's notes, and say so if advice goes against them.
- actions are the ordered steps; advice is the judgement on what belongs. Don't repeat the same wording in both.
- questions: 2-4 questions specific to this portfolio that the investor should think about (e.g. whether they need
  two funds that hold the same stocks, or what a position is for), each with your own direct answer and its figures.
  No generic questions like "what is your risk tolerance?" unless the data makes it the real issue.
- If broker_data_unavailable is true, the broker didn't answer and the account figures are an older saved copy: say so in
  the summary and be careful with anything that depends on current cash or positions."""


@router.get("/portfolio", response_model=PortfolioAnalysisResponse | None)
def get_portfolio_analysis(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    """The last saved portfolio review, or null."""
    saved = _load(conn, user.id, _PORTFOLIO_KEY)
    if not saved:
        return None
    try:
        # Reviews saved before advice and questions existed stay readable until the next run.
        if isinstance(saved[0].get("analysis"), dict):
            saved[0]["analysis"].setdefault("advice", [])
            saved[0]["analysis"].setdefault("questions", [])
        return PortfolioAnalysisResponse(**saved[0], created_at=saved[1])
    except Exception:  # stored with an older shape
        return None


@router.post("/portfolio", response_model=PortfolioAnalysisResponse)
async def analyze_portfolio(
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
    llm: Annotated[LLMClient | None, Depends(get_llm)],
    source_for: Annotated[BrokerSource, Depends(get_broker_source)],
    lang: Annotated[Literal["en", "uk"], Query()] = "en",
):
    if llm is None:
        raise HTTPException(status_code=503, detail="AI analysis is not configured: set GEMINI_API_KEY in back/.env")
    facts, account, tickers = await run_in_threadpool(_gather_portfolio, db, user, source_for)
    facts.update(await run_in_threadpool(_portfolio_insights, facts["positions"]))
    result = await _run(
        llm,
        _portfolio_prompt(facts, lang),
        PortfolioAnalysis,
        label="portfolio",
        context={"lang": lang, "tickers": tickers, "owned": {p["ticker"] for p in facts["positions"]}},
        system=_PORTFOLIO_SYSTEM,
    )
    data = {
        "analysis": result.value.model_dump(),
        "model": result.model,
        "lang": lang,
        "account_value": round(account, 2),
        "stale_data": bool(facts["broker_data_unavailable"]),
    }
    created_at = await run_in_threadpool(using, db, _save, user.id, _PORTFOLIO_KEY, data)
    return PortfolioAnalysisResponse(**data, created_at=created_at)
