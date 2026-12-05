"""Investing endpoints under /investing. The code lives in topic modules (common, market, portfolio, trades, picking,
notes, funding, wealth); this module joins their routes into one router and re-exports their names, so code and
tests that import from app.investing.router keep working."""

from fastapi import APIRouter

from app.investing import common
from app.investing import market
from app.investing import portfolio
from app.investing import trades
from app.investing import picking
from app.investing import notes
from app.investing import funding
from app.investing import wealth
from app.investing.common import (  # noqa: F401  (re-exported)
    _IMPORT_COLUMNS,
    _date_to_iso,
    _fmt_pct,
    _import_number,
    _import_ticker,
    _live,
    _parse_date,
    _parse_num,
    _read_import_table,
    borrowed,
    get_broker_source,
)
from app.investing.market import (  # noqa: F401  (re-exported)
    _BROWSER_UA,
    _COINGECKO_IDS,
    _FUNDAMENTALS_CACHE_TTL_SECONDS,
    _FUNDAMENTALS_FAILURE_TTL_SECONDS,
    _FX_PAST_TTL,
    _FX_TTL,
    _PRICE_CACHE_TTL_SECONDS,
    _PROFILE_CACHE_TTL_SECONDS,
    _QUOTE_WORKERS,
    _fetch_coingecko_crypto_quotes,
    _fetch_finviz_fundamentals,
    _fetch_finviz_profile,
    _fetch_fx_rate_to_usd,
    _fetch_market_prices,
    _fetch_stooq_price,
    _fetch_yahoo_chart_quote,
    _fetch_yahoo_prices,
    _fetch_yahoo_quote_rows,
    _finviz_field,
    _fundamentals_cache,
    _fx_cache,
    _price_cache,
    _profile_cache,
    _quote_rows,
    _ticker_base_crypto,
)
from app.investing.portfolio import (  # noqa: F401  (re-exported)
    _BENCHMARK_CACHE_TTL_SECONDS,
    _benchmark_cache,
    _calc_metrics_from_holdings,
    _enrich_entries,
    get_benchmark,
    get_capital_entries,
    get_fundamentals,
    get_holdings,
    get_metrics,
    get_profiles,
    get_quotes,
    import_holdings,
    update_capital_entries,
    update_holdings,
    update_metrics,
)
from app.investing.trades import (  # noqa: F401  (re-exported)
    _CURRENCY_SYMBOLS,
    _TRADE_IMPORT_COLUMNS,
    _TRADE_REQUIRED,
    _calc_activity_yearly_summary,
    _enrich_activities_with_usd,
    _import_money,
    _import_trade_date,
    _to_trade_currency,
    get_activities,
    import_activities,
    update_activities,
)
from app.investing.picking import (  # noqa: F401  (re-exported)
    _PICKING_STORED_KEYS,
    _enrich_picking_rows,
    _normalize_stored_picking_row,
    _pick_row_to_storage,
    get_picking,
    update_picking,
)
from app.investing.notes import (  # noqa: F401  (re-exported)
    DEFAULT_INVESTING_NOTES,
    get_notes,
    update_notes,
)
from app.investing.funding import (  # noqa: F401  (re-exported)
    _external_total,
    _normalize_refill_row,
    _sort_refill_rows,
    get_refills,
    update_refills,
)
from app.investing.wealth import (  # noqa: F401  (re-exported)
    _CRYPTO_DEFAULT_RULES,
    _RATES_CACHE_TTL_SECONDS,
    _broker_response,
    _crypto_response,
    _load_crypto,
    _normalize_crypto_refill,
    _normalize_crypto_rules,
    _rates_cache,
    _save_crypto,
    _sort_crypto_refills,
    get_broker,
    get_crypto,
    get_rates,
    get_total,
    import_crypto_orders,
    update_broker,
    update_crypto,
    update_total,
)

router = APIRouter(prefix="/investing", tags=["investing"])
router.include_router(portfolio.router)
router.include_router(trades.router)
router.include_router(picking.router)
router.include_router(notes.router)
router.include_router(funding.router)
router.include_router(wealth.router)
