"""Market data from unofficial sources: Yahoo and Stooq prices, CoinGecko crypto, Finviz fundamentals and profiles,
Frankfurter exchange rates. Every lookup is cached and a failure degrades to no value, never an error."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from html import unescape
from typing import Any
import json
import re
import time
from urllib.parse import quote
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from app.logs import source_failed
from app.investing.schemas import InvestingTickerProfile
from app.investing.common import _date_to_iso, _parse_num


_PRICE_CACHE_TTL_SECONDS = 120


_FUNDAMENTALS_CACHE_TTL_SECONDS = 60 * 60


_price_cache: dict[str, tuple[float, float]] = {}


_fundamentals_cache: dict[str, tuple[float | None, float | None, float]] = {}


_fx_cache: dict[str, tuple[float | None, float]] = {}  # rate (None: the source has none), when it was fetched


_FX_TTL = 6 * 60 * 60  # today's rate, and a failed lookup: try again later


_FX_PAST_TTL = 30 * 24 * 60 * 60  # a past day's rate never changes


def _fetch_fx_rate_to_usd(currency: str, trade_date: str) -> float | None:
    cur = str(currency or "").strip().upper()
    if not cur:
        return None
    if cur == "USD":
        return 1.0

    iso_date = _date_to_iso(trade_date)
    cache_key = f"{cur}:{iso_date}"
    now = time.time()
    cached = _fx_cache.get(cache_key)
    past = iso_date < datetime.utcnow().strftime("%Y-%m-%d")
    # A failure is remembered too: the ECB has no rouble rates after March 2022, and asking again on every page
    # load cost a network round trip per trade, or a 6 s timeout each when the service was slow.
    if cached and now - cached[1] < (_FX_PAST_TTL if past and cached[0] is not None else _FX_TTL):
        return cached[0]

    urls = [  # .dev directly: .app answers every call with a redirect there
        f"https://api.frankfurter.dev/v1/{iso_date}?from={quote(cur)}&to=USD",
        f"https://api.frankfurter.dev/v1/latest?from={quote(cur)}&to=USD",
    ]
    for url in urls:
        req = Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"})
        try:
            with urlopen(req, timeout=6) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as exc:
            source_failed("Frankfurter FX", exc)
            continue
        rates = payload.get("rates", {})
        rate = rates.get("USD")
        if isinstance(rate, (int, float)) and float(rate) > 0:
            value = float(rate)
            _fx_cache[cache_key] = (value, now)
            return value
    _fx_cache[cache_key] = (None, now)
    return None


def _fetch_yahoo_prices(tickers: list[str]) -> dict[str, float]:
    rows = _fetch_yahoo_quote_rows(tickers)
    prices: dict[str, float] = {}
    for symbol, item in rows.items():
        price = item.get("regularMarketPrice")
        if isinstance(price, (int, float)):
            prices[symbol] = float(price)
    return prices


def _fetch_stooq_price(ticker: str) -> float | None:
    symbol = ticker.lower().strip()
    if not symbol:
        return None
    url = f"https://stooq.com/q/l/?s={quote(symbol)}.us&i=d"
    req = Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0",
            "Accept": "text/csv,text/plain,*/*",
        },
    )
    try:
        with urlopen(req, timeout=6) as response:
            raw = response.read().decode("utf-8", "ignore").strip()
    except (HTTPError, URLError, TimeoutError) as exc:
        source_failed("Stooq quotes", exc)
        return None
    if not raw:
        return None
    first = raw.splitlines()[0]
    parts = [p.strip() for p in first.split(",")]
    # Expected format: SYMBOL,DATE,TIME,OPEN,HIGH,LOW,CLOSE,VOLUME
    if len(parts) < 7:
        return None
    close = _parse_num(parts[6])
    return close if close > 0 else None


def _fetch_market_prices(tickers: list[str]) -> dict[str, float]:
    now = time.time()
    result: dict[str, float] = {}
    missing: list[str] = []
    for ticker in tickers:
        cached = _price_cache.get(ticker)
        if cached and now - cached[1] < _PRICE_CACHE_TTL_SECONDS:
            result[ticker] = cached[0]
        else:
            missing.append(ticker)

    if missing:
        yahoo_prices = _fetch_yahoo_prices(missing)
        need_stooq: list[str] = []
        for ticker in missing:
            price = yahoo_prices.get(ticker)
            if isinstance(price, (int, float)) and float(price) > 0:
                value = float(price)
                result[ticker] = value
                _price_cache[ticker] = (value, now)
            else:
                need_stooq.append(ticker)
        # Parallel so an unreachable Stooq costs one timeout, not one per ticker.
        with ThreadPoolExecutor(max_workers=_QUOTE_WORKERS) as pool:
            stooq_prices = list(pool.map(_fetch_stooq_price, need_stooq))
        for ticker, stooq_price in zip(need_stooq, stooq_prices):
            if isinstance(stooq_price, (int, float)) and float(stooq_price) > 0:
                value = float(stooq_price)
                result[ticker] = value
                _price_cache[ticker] = (value, now)
    return result


_QUOTE_WORKERS = 10


def _fetch_yahoo_chart_quote(ticker: str) -> dict | None:
    """One ticker via Yahoo v8 chart (the v7 bulk quote API now requires a crumb and returns nothing)."""
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{quote(ticker)}?range=1d&interval=1d"
    req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urlopen(req, timeout=8) as response:
            payload = json.loads(response.read().decode("utf-8"))
        meta = payload["chart"]["result"][0]["meta"]
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, KeyError, IndexError, TypeError) as exc:
        source_failed("Yahoo quotes", exc)
        return None
    price = meta.get("regularMarketPrice")
    if not isinstance(price, (int, float)):
        return None
    row: dict = {"regularMarketPrice": float(price)}
    prev = meta.get("chartPreviousClose")
    if isinstance(prev, (int, float)) and prev > 0:
        row["regularMarketChangePercent"] = (float(price) / float(prev) - 1) * 100
    return row


def _quote_rows(tickers: list[str], src: Any = None) -> dict[str, dict]:
    """Live prices: from the broker (Freedom24, real time) when connected, the rest from Yahoo."""
    rows: dict[str, dict] = {}
    if src is not None:
        try:
            rows = src.quotes(tickers)
        except Exception as exc:  # broker unreachable: Yahoo for everything
            source_failed("Freedom24 quotes", exc)
            rows = {}
    rest = [t for t in tickers if t not in rows]
    if rest:
        rows.update(_fetch_yahoo_quote_rows(rest))
    return rows


def _fetch_yahoo_quote_rows(tickers: list[str]) -> dict[str, dict]:
    """Ticker (uppercase) → {regularMarketPrice, regularMarketChangePercent?}, fetched in parallel."""
    if not tickers:
        return {}
    with ThreadPoolExecutor(max_workers=_QUOTE_WORKERS) as pool:
        results = list(pool.map(_fetch_yahoo_chart_quote, tickers))
    return {t.upper().strip(): row for t, row in zip(tickers, results) if row}


# Base symbol (BTC, ETH) → CoinGecko id for /simple/price (fills gaps when Yahoo/Stooq miss crypto).
_COINGECKO_IDS: dict[str, str] = {
    "BTC": "bitcoin",
    "ETH": "ethereum",
    "SOL": "solana",
    "BNB": "binancecoin",
    "XRP": "ripple",
    "ADA": "cardano",
    "DOGE": "dogecoin",
    "DOT": "polkadot",
    "MATIC": "matic-network",
    "AVAX": "avalanche-2",
    "LINK": "chainlink",
    "ATOM": "cosmos",
    "LTC": "litecoin",
    "TRX": "tron",
    "SHIB": "shiba-inu",
    "UNI": "uniswap",
    "ARB": "arbitrum",
    "OP": "optimism",
    "APT": "aptos",
    "NEAR": "near",
}


def _ticker_base_crypto(t: str) -> str:
    u = t.upper().strip()
    if u.endswith("-USD"):
        return u[:-4]
    return u


def _fetch_coingecko_crypto_quotes(tickers: list[str]) -> tuple[dict[str, float], dict[str, float]]:
    """Prices (USD) and ~24h change % from CoinGecko. Keys match requested tickers (e.g. BTC-USD)."""
    prices: dict[str, float] = {}
    day_pct: dict[str, float] = {}
    id_to_tickers: dict[str, list[str]] = {}
    for t in tickers:
        base = _ticker_base_crypto(t)
        cg_id = _COINGECKO_IDS.get(base)
        if cg_id:
            id_to_tickers.setdefault(cg_id, []).append(t)
    if not id_to_tickers:
        return prices, day_pct
    ids_param = ",".join(sorted(id_to_tickers.keys()))
    url = (
        "https://api.coingecko.com/api/v3/simple/price"
        f"?ids={ids_param}&vs_currencies=usd&include_24hr_change=true"
    )
    try:
        with urlopen(url, timeout=12) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as exc:
        source_failed("CoinGecko prices", exc)
        return prices, day_pct
    if not isinstance(payload, dict):
        return prices, day_pct
    for cg_id, tlist in id_to_tickers.items():
        row = payload.get(cg_id)
        if not isinstance(row, dict):
            continue
        usd = row.get("usd")
        ch = row.get("usd_24h_change")
        if isinstance(usd, (int, float)) and float(usd) > 0:
            for t in tlist:
                prices[t] = float(usd)
        if isinstance(ch, (int, float)):
            for t in tlist:
                day_pct[t] = float(ch)
    return prices, day_pct


_BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
)


# Failed fetches are retried sooner than successful ones are refreshed.
_FUNDAMENTALS_FAILURE_TTL_SECONDS = 5 * 60


def _finviz_field(html: str, boxover: str) -> str:
    """Text of the first <b> value right after a Finviz snapshot label (e.g. "1.08", "3.64 (0.68%)", "-")."""
    # Take the first <b> after the label and strip inner tags: coloured values are wrapped in a <span>,
    # and matching "<b>[^<]*</b>" would skip them and read a later cell instead.
    m = re.search(rf'data-boxover-html="{re.escape(boxover)}".*?<b>(.*?)</b>', html, re.S)
    return unescape(re.sub(r"<[^>]+>", "", m.group(1))).strip() if m else ""


def _fetch_finviz_fundamentals(ticker: str) -> tuple[float | None, float | None]:
    """(dividend yield as a fraction, beta). None = unknown; a non-payer's yield is 0.0, not None."""
    now = time.time()
    cached = _fundamentals_cache.get(ticker)
    if cached:
        failed = cached[0] is None and cached[1] is None
        ttl = _FUNDAMENTALS_FAILURE_TTL_SECONDS if failed else _FUNDAMENTALS_CACHE_TTL_SECONDS
        if now - cached[2] < ttl:
            return cached[0], cached[1]

    url = f"https://finviz.com/quote.ashx?t={quote(ticker)}&p=d"
    # Finviz rejects bare "Mozilla/5.0"; it needs a full browser User-Agent.
    req = Request(url, headers={"User-Agent": _BROWSER_UA, "Accept": "text/html,application/xhtml+xml,*/*"})
    try:
        with urlopen(req, timeout=7) as response:
            html = response.read().decode("utf-8", "ignore")
    except (HTTPError, URLError, TimeoutError) as exc:
        source_failed("Finviz fundamentals", exc)
        _fundamentals_cache[ticker] = (None, None, now)
        return None, None

    beta_text = _finviz_field(html, "Beta")
    beta = _parse_num(beta_text) if beta_text and beta_text != "-" else None
    if isinstance(beta, float) and beta <= 0:
        beta = None

    div_yield: float | None = None
    if 'data-boxover-html="Trailing 12 Months Dividend"' in html:
        pct = re.search(r"\(([-+]?\d+(?:\.\d+)?)%\)", _finviz_field(html, "Trailing 12 Months Dividend"))
        div_yield = float(pct.group(1)) / 100.0 if pct else 0.0

    _fundamentals_cache[ticker] = (div_yield, beta, now)
    return div_yield, beta


_PROFILE_CACHE_TTL_SECONDS = 24 * 60 * 60


_profile_cache: dict[str, tuple[InvestingTickerProfile | None, float]] = {}


def _fetch_finviz_profile(ticker: str) -> InvestingTickerProfile | None:
    """Company/fund name and an industry label: sector for stocks, "ETF · <category>" for funds."""
    now = time.time()
    cached = _profile_cache.get(ticker)
    if cached:
        ttl = _PROFILE_CACHE_TTL_SECONDS if cached[0] else _FUNDAMENTALS_FAILURE_TTL_SECONDS
        if now - cached[1] < ttl:
            return cached[0]

    url = f"https://finviz.com/quote.ashx?t={quote(ticker)}&p=d"
    req = Request(url, headers={"User-Agent": _BROWSER_UA, "Accept": "text/html,application/xhtml+xml,*/*"})
    try:
        with urlopen(req, timeout=7) as response:
            html = response.read().decode("utf-8", "ignore")
    except (HTTPError, URLError, TimeoutError) as exc:
        source_failed("Finviz profiles", exc)
        _profile_cache[ticker] = (None, now)
        return None

    # <title>MSFT - Microsoft Corp Stock Price and Quote</title>
    title = re.search(r"<title>\s*[^<]*?\s-\s(.*?)\s+Stock Price and Quote\s*</title>", html, re.S)
    name = unescape(title.group(1).strip()) if title else ""

    # Funds carry an "Asset Type" field; their sector link is not meaningful (VOO shows "Financial").
    if 'snapshot-td-label">Asset Type<' in html:
        category = re.search(r'snapshot-td-label">Category<.*?<b>(.*?)</b>', html, re.S)
        category_text = unescape(re.sub(r"<[^>]+>", "", category.group(1))).strip() if category else ""
        industry = f"ETF · {category_text}" if category_text else "ETF"
    else:
        sector = re.search(r'href="screener\?v=111&(?:amp;)?f=sec_[^"]*"[^>]*>([^<]+)</a>', html)
        industry = unescape(sector.group(1).strip()) if sector else ""

    def number_field(boxover: str) -> str:
        text = _finviz_field(html, boxover)
        return text if re.fullmatch(r"-?\d+(?:\.\d+)?", text) else ""  # "-" means not applicable

    profile = (
        InvestingTickerProfile(
            name=name,
            industry=industry,
            pe=number_field("Price-to-Earnings (ttm)"),
            eps=number_field("Diluted EPS (ttm)"),
        )
        if (name or industry)
        else None
    )
    _profile_cache[ticker] = (profile, now)
    return profile
