"""AI analysis with Gemini: one ticker, the whole portfolio, and the stock page's buy decision.

Ticker: everything you entered about it (buy zones, price goals, notes, position, trades) plus market
data (Finviz snapshot, Yahoo headlines). Portfolio: every holding at live prices, cash, deposits,
realized gains, dividends, target weights and the watchlist buy zones. Both return a structured,
validated answer; the latest of each is saved, so it's there when you come back.

The code lives in analysis_common, analysis_portfolio, analysis_review and analysis_ticker; this module joins their
routes and re-exports their names. The one-ticker routes go last: /{ticker} would also match /portfolio."""

from fastapi import APIRouter

from app.investing import analysis_common
from app.investing import analysis_portfolio
from app.investing import analysis_review
from app.investing import analysis_ticker
from app.investing.analysis_common import (  # noqa: F401  (re-exported)
    BrokerSource,
    Confidence,
    R,
    T,
    Verdict,
    _NOTES_LIMIT,
    _TICKER,
    _account_holdings,
    _from_saved_copy,
    _guarded,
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
    logger,
)
from app.investing.analysis_portfolio import (  # noqa: F401  (re-exported)
    AdviceKind,
    Health,
    PortfolioAction,
    PortfolioAdvice,
    PortfolioAnalysis,
    PortfolioAnalysisResponse,
    PortfolioMove,
    PortfolioQuestion,
    _PORTFOLIO_KEY,
    _PORTFOLIO_SYSTEM,
    _dmy_ts,
    _gather_portfolio,
    _no_field_names,
    _portfolio_insights,
    _portfolio_prompt,
    _signed_usd,
    analyze_portfolio,
    fund_overlaps,
    get_portfolio_analysis,
    stocks_inside_funds,
)
from app.investing.analysis_review import (  # noqa: F401  (re-exported)
    BuyVerdict,
    CompanyHealth,
    Room,
    StockFit,
    StockReview,
    StockReviewResponse,
    Zone,
    _BUCKET_RULES,
    _ESTIMATE_PERIODS,
    _FULL_TEXT,
    _REVIEW_SYSTEM,
    _ZONE_TEXT,
    _build_review,
    _company_facts,
    _fit_facts,
    _review_key,
    _review_prompt,
    _stock_fit,
    compute_fit,
    get_stock_fit,
    get_stock_review,
    review_stock,
)
from app.investing.analysis_ticker import (  # noqa: F401  (re-exported)
    AnalysisResponse,
    StockAnalysis,
    _SYSTEM,
    _gather,
    _prompt,
    analyze,
    get_analysis,
)

router = APIRouter(prefix="/investing/analysis", tags=['investing'])
router.include_router(analysis_portfolio.router)
router.include_router(analysis_review.router)
router.include_router(analysis_ticker.router)
