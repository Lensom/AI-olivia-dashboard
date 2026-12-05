"""The stock portfolio: holdings, their quotes, profiles and fundamentals, the S&P 500 benchmark, the portfolio
metrics, the capital history, and importing holdings from a spreadsheet."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Annotated, Any
from collections.abc import Callable
import json
import time
from urllib.parse import quote
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from psycopg import Connection
from psycopg.types.json import Json

from app.auth.router import Db, get_current_user, get_conn
from app.auth.schemas import UserResponse
from app.versioning import BaseVersion, check_base_version
from app.investing.schemas import (
    InvestingCapitalEntriesResponse,
    InvestingCapitalEntriesUpdateRequest,
    InvestingCapitalEntry,
    InvestingHoldingImportRow,
    InvestingHoldingsImportResponse,
    InvestingHoldingsResponse,
    InvestingHoldingsUpdateRequest,
    InvestingMetricsResponse,
    InvestingMetricsUpdateRequest,
    InvestingQuotesResponse,
    InvestingProfilesResponse,
    InvestingBenchmarkResponse,
    InvestingFundamentalsResponse,
    InvestingTickerFundamentals,
)
from app.investing.common import (
    _IMPORT_COLUMNS,
    _fmt_pct,
    _import_number,
    _import_ticker,
    _live,
    _parse_date,
    _parse_num,
    _read_import_table,
    get_broker_source,
)
from app.investing.market import (
    _BROWSER_UA,
    _COINGECKO_IDS,
    _QUOTE_WORKERS,
    _fetch_coingecko_crypto_quotes,
    _fetch_finviz_fundamentals,
    _fetch_finviz_profile,
    _fetch_market_prices,
    _quote_rows,
    _ticker_base_crypto,
)

router = APIRouter()


def _enrich_entries(entries: list[dict]) -> list[InvestingCapitalEntry]:
    enriched: list[InvestingCapitalEntry] = []
    sorted_entries = sorted(entries, key=lambda e: _parse_date(str(e.get("date", ""))))
    prev_total = 0.0
    for raw in sorted_entries:
        deposit = _parse_num(str(raw.get("deposit", "0")))
        total_value = _parse_num(str(raw.get("total_value", "0")))

        # "%" column: how total value changed between start/end of year.
        # (start ~ previous row total, end ~ current row total).
        roi = ((total_value - prev_total) / prev_total * 100.0) if prev_total > 0 else 0.0

        # "1Y" column: portfolio performance for the year accounting for top-ups.
        # First row uses only current deposit as base.
        # Next rows use previous total + current deposit.
        base = deposit if prev_total <= 0 else (prev_total + deposit)
        one_year = ((total_value - base) / base * 100.0) if base > 0 else 0.0

        prev_total = total_value
        enriched.append(
            InvestingCapitalEntry(
                id=str(raw.get("id", "")),
                date=str(raw.get("date", "")),
                deposit=str(raw.get("deposit", "")),
                total_value=str(raw.get("total_value", "")),
                roi_percent=_fmt_pct(roi),
                one_year_percent=_fmt_pct(one_year),
            )
        )
    return enriched


def _calc_metrics_from_holdings(holdings: list[dict]) -> tuple[str, str, dict[str, str]]:
    tickers: list[str] = []
    shares_by_ticker: dict[str, float] = {}
    for row in holdings:
        ticker = str(row.get("ticker", "")).strip().upper()
        if not ticker:
            continue
        shares = _parse_num(str(row.get("shares", "0")))
        shares_by_ticker[ticker] = shares_by_ticker.get(ticker, 0.0) + max(0.0, shares)
        tickers.append(ticker)
    unique_tickers = list(dict.fromkeys(tickers))[:50]
    if not unique_tickers:
        return "—", "—", {}

    prices = _fetch_market_prices(unique_tickers)
    values_by_ticker: dict[str, float] = {}
    total_value = 0.0
    for ticker in unique_tickers:
        price = prices.get(ticker)
        if not isinstance(price, (int, float)):
            continue
        value = float(price) * shares_by_ticker.get(ticker, 0.0)
        if value <= 0:
            continue
        values_by_ticker[ticker] = value
        total_value += value

    if total_value <= 0:
        return "—", "—", {}

    weighted_div_yield = 0.0
    weighted_beta = 0.0
    div_weight_total = 0.0
    beta_weight_total = 0.0
    allocation_percent: dict[str, str] = {}

    tickers_with_value = list(values_by_ticker)
    with ThreadPoolExecutor(max_workers=_QUOTE_WORKERS) as pool:
        fundamentals = dict(zip(tickers_with_value, pool.map(_fetch_finviz_fundamentals, tickers_with_value)))

    for ticker, value in values_by_ticker.items():
        weight = value / total_value
        allocation_percent[ticker] = f"{(weight * 100.0):.2f}%"

        div_yield, beta = fundamentals[ticker]
        if isinstance(div_yield, (int, float)):
            weighted_div_yield += weight * float(div_yield)
            div_weight_total += weight

        if isinstance(beta, (int, float)):
            weighted_beta += weight * float(beta)
            beta_weight_total += weight

    # Average over the holdings we have data for, so a missing ticker doesn't drag the result toward 0.
    div_yield_percent = f"{(weighted_div_yield / div_weight_total * 100.0):.2f}%" if div_weight_total > 0 else "—"
    beta_value = f"{(weighted_beta / beta_weight_total):.2f}" if beta_weight_total > 0 else "—"
    return div_yield_percent, beta_value, allocation_percent


@router.get("/profiles", response_model=InvestingProfilesResponse)
def get_profiles(
    tickers: Annotated[str, Query(description="Comma-separated tickers, e.g. AAPL,VOO")] = "",
    user: Annotated[UserResponse, Depends(get_current_user)] = None,
):
    """Name and industry per ticker (Finviz), used to autofill holdings. Unknown tickers are omitted."""
    _ = user.id
    unique = list(dict.fromkeys(t.strip().upper() for t in tickers.split(",") if t.strip()))[:50]
    if not unique:
        return InvestingProfilesResponse()
    with ThreadPoolExecutor(max_workers=_QUOTE_WORKERS) as pool:
        results = list(pool.map(_fetch_finviz_profile, unique))
    return InvestingProfilesResponse(profiles={t: p for t, p in zip(unique, results) if p})


@router.get("/fundamentals", response_model=InvestingFundamentalsResponse)
def get_fundamentals(
    tickers: Annotated[str, Query(description="Comma-separated tickers, e.g. AAPL,VOO")] = "",
    user: Annotated[UserResponse, Depends(get_current_user)] = None,
):
    """Per-ticker beta and dividend yield (Finviz, cached); tickers with no data are omitted."""
    _ = user.id
    unique = list(dict.fromkeys(t.strip().upper() for t in tickers.split(",") if t.strip()))[:50]
    if not unique:
        return InvestingFundamentalsResponse()
    with ThreadPoolExecutor(max_workers=_QUOTE_WORKERS) as pool:
        results = list(pool.map(_fetch_finviz_fundamentals, unique))
    out: dict[str, InvestingTickerFundamentals] = {}
    for t, (div_yield, beta) in zip(unique, results):
        if div_yield is None and beta is None:
            continue
        out[t] = InvestingTickerFundamentals(
            beta=beta,
            div_yield_percent=round(div_yield * 100.0, 4) if div_yield is not None else None,
        )
    return InvestingFundamentalsResponse(fundamentals=out)


_BENCHMARK_CACHE_TTL_SECONDS = 6 * 60 * 60


_benchmark_cache: dict[str, tuple[InvestingBenchmarkResponse, float]] = {}


@router.get("/benchmark", response_model=InvestingBenchmarkResponse)
def get_benchmark(
    user: Annotated[UserResponse, Depends(get_current_user)],
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
    symbol: Annotated[str, Query(description="Benchmark ticker, e.g. SPY")] = "SPY",
):
    """Calendar-year total returns: from your broker's daily prices and dividends (Freedom24) when connected,
    else from Yahoo monthly adjusted closes (last bar of each year vs the previous)."""
    sym = symbol.strip().upper() or "SPY"
    live = _live(source_for, user, lambda src: src.benchmark_yearly(sym))
    if live:
        return InvestingBenchmarkResponse(symbol=sym, yearly_return_percent=live, as_of=datetime.utcnow().isoformat(), source="freedom24")
    now = time.time()
    cached = _benchmark_cache.get(sym)
    if cached and now - cached[1] < _BENCHMARK_CACHE_TTL_SECONDS:
        return cached[0]

    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{quote(sym)}?range=10y&interval=1mo&events=div"
    req = Request(url, headers={"User-Agent": _BROWSER_UA})
    try:
        with urlopen(req, timeout=10) as response:
            result = json.loads(response.read().decode("utf-8"))["chart"]["result"][0]
        timestamps = result["timestamp"]
        adjclose = result["indicators"]["adjclose"][0]["adjclose"]
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, KeyError, IndexError, TypeError):
        return InvestingBenchmarkResponse(symbol=sym)

    last_by_year: dict[int, float] = {}
    for ts, price in zip(timestamps, adjclose):
        if isinstance(price, (int, float)) and price > 0:
            last_by_year[datetime.utcfromtimestamp(ts).year] = float(price)
    years = sorted(last_by_year)
    yearly = {
        str(y): round((last_by_year[y] / last_by_year[y - 1] - 1) * 100.0, 2) for y in years if y - 1 in last_by_year
    }
    res = InvestingBenchmarkResponse(symbol=sym, yearly_return_percent=yearly, as_of=datetime.utcnow().isoformat())
    _benchmark_cache[sym] = (res, now)
    return res


@router.get("/quotes", response_model=InvestingQuotesResponse)
def get_quotes(
    user: Annotated[UserResponse, Depends(get_current_user)],
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
    tickers: Annotated[str, Query(description="Comma-separated tickers, e.g. AAPL,MSFT")] = "",
):
    parsed = [t.strip().upper() for t in tickers.split(",") if t.strip()]
    unique_tickers = list(dict.fromkeys(parsed))[:50]
    if not unique_tickers:
        return InvestingQuotesResponse(prices={}, day_change_percent={}, as_of=datetime.utcnow().isoformat())
    src = source_for(user)
    rows = _quote_rows(unique_tickers, src)
    from_broker = src is not None and any("marketStatus" in r for r in rows.values())
    prices: dict[str, float] = {}
    day_change: dict[str, float] = {}
    missing_prices: list[str] = []
    for t in unique_tickers:
        q = rows.get(t)
        if q:
            rm = q.get("regularMarketPrice")
            if isinstance(rm, (int, float)) and float(rm) > 0:
                prices[t] = float(rm)
            ch = q.get("regularMarketChangePercent")
            if isinstance(ch, (int, float)):
                day_change[t] = float(ch)
        if t not in prices:
            missing_prices.append(t)
    if missing_prices:
        backup = _fetch_market_prices(missing_prices)
        for t, p in backup.items():
            if t not in prices and isinstance(p, (int, float)) and float(p) > 0:
                prices[t] = float(p)

    crypto_mapped = [t for t in unique_tickers if _COINGECKO_IDS.get(_ticker_base_crypto(t))]
    if crypto_mapped:
        cg_prices, cg_day = _fetch_coingecko_crypto_quotes(crypto_mapped)
        for t, p in cg_prices.items():
            if t not in prices:
                prices[t] = p
        for t, d in cg_day.items():
            if t not in day_change:
                day_change[t] = d

    return InvestingQuotesResponse(
        prices=prices,
        day_change_percent=day_change,
        as_of=datetime.utcnow().isoformat(),
        source="freedom24" if from_broker else "",
    )


@router.get("/metrics", response_model=InvestingMetricsResponse)
def get_metrics(
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
):
    with db() as conn:  # returned before the quotes are fetched
        row = conn.execute(
            "SELECT holdings FROM investing_holdings WHERE user_id = %s",
            (user.id,),
        ).fetchone()
    holdings = row[0] if row and isinstance(row[0], list) else []
    try:
        div_yield_percent, beta, allocation_percent = _calc_metrics_from_holdings(holdings)
    except Exception:
        # Never fail the dashboard because of upstream quote issues or malformed holdings.
        div_yield_percent, beta, allocation_percent = "—", "—", {}
    return InvestingMetricsResponse(
        div_yield_percent=div_yield_percent,
        beta=beta,
        allocation_percent=allocation_percent,
    )


@router.put("/metrics", response_model=InvestingMetricsResponse)
def update_metrics(
    payload: InvestingMetricsUpdateRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    # Keep existing values if fields are omitted.
    current = conn.execute(
        "SELECT div_yield_percent, beta FROM investing_metrics WHERE user_id = %s",
        (user.id,),
    ).fetchone()

    div_yield = payload.div_yield_percent if payload.div_yield_percent is not None else (current[0] if current else "—")
    beta = payload.beta if payload.beta is not None else (current[1] if current else "—")

    conn.execute(
        """
        INSERT INTO investing_metrics(user_id, div_yield_percent, beta, updated_at)
        VALUES (%s, %s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET div_yield_percent = EXCLUDED.div_yield_percent,
                      beta = EXCLUDED.beta,
                      updated_at = NOW()
        """,
        (user.id, div_yield, beta),
    )
    conn.commit()
    return InvestingMetricsResponse(div_yield_percent=div_yield, beta=beta, allocation_percent={})


@router.get("/holdings", response_model=InvestingHoldingsResponse)
def get_holdings(
    user: Annotated[UserResponse, Depends(get_current_user)],
    db: Db,
    source_for: Annotated[Callable[[UserResponse], Any], Depends(get_broker_source)],
):
    with db() as conn:  # returned before the broker is asked
        row = conn.execute(
            "SELECT holdings, updated_at FROM investing_holdings WHERE user_id = %s",
            (user.id,),
        ).fetchone()
    # Broker numbers, with your targets / industries / names from the saved rows.
    live = _live(source_for, user, lambda src: src.holdings(row[0] if row and isinstance(row[0], list) else []))
    if live is not None:
        return InvestingHoldingsResponse(holdings=live, updated_at=datetime.now().isoformat(), source="freedom24")
    if not row:
        return InvestingHoldingsResponse(holdings=[], updated_at=None)
    return InvestingHoldingsResponse(holdings=row[0], updated_at=str(row[1]))


@router.put("/holdings", response_model=InvestingHoldingsResponse)
def update_holdings(
    payload: InvestingHoldingsUpdateRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_holdings", user.id, base_version)
    holdings_json = [h.model_dump() for h in payload.holdings]
    row = conn.execute(
        """
        INSERT INTO investing_holdings(user_id, holdings, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET holdings = EXCLUDED.holdings,
                      updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(holdings_json)),
    ).fetchone()
    conn.commit()
    updated_at = str(row[0]) if row else None
    return InvestingHoldingsResponse(holdings=holdings_json, updated_at=updated_at)


@router.post("/holdings/import", response_model=InvestingHoldingsImportResponse)
async def import_holdings(
    user: Annotated[UserResponse, Depends(get_current_user)],
    file: UploadFile = File(...),
):
    """Parse a holdings spreadsheet. Nothing is persisted: the client merges rows and saves via PUT /holdings."""
    filename = (file.filename or "").lower()
    if not filename.endswith((".xlsx", ".xlsm", ".csv")):
        raise HTTPException(status_code=400, detail="Upload an .xlsx or .csv file.")
    table = _read_import_table(filename, await file.read())

    header_idx = next(
        (i for i, r in enumerate(table) if any(str(c or "").strip().lower() == "ticker" for c in r)),
        None,
    )
    if header_idx is None:
        raise HTTPException(status_code=400, detail="No header row with a 'Ticker' column found.")
    columns: dict[str, int] = {}
    for i, cell in enumerate(table[header_idx]):
        key = _IMPORT_COLUMNS.get(str(cell or "").strip().lower())
        if key and key not in columns:
            columns[key] = i
    missing = [label for label, key in _IMPORT_COLUMNS.items() if key not in columns]
    if missing:
        raise HTTPException(status_code=400, detail=f"Missing columns: {', '.join(missing)}.")

    rows: list[InvestingHoldingImportRow] = []
    skipped: list[str] = []
    for r in table[header_idx + 1 :]:
        cell = lambda key: r[columns[key]] if columns[key] < len(r) else None  # noqa: E731
        ticker = _import_ticker(cell("ticker"))
        if not ticker:
            continue
        nums = {key: _import_number(cell(key)) for key in ("shares", "avgBuyPrice", "marketPrice", "marketValue")}
        if nums["shares"] is None or nums["avgBuyPrice"] is None:
            skipped.append(ticker)
            continue
        price = nums["marketPrice"] or 0.0
        rows.append(
            InvestingHoldingImportRow(
                ticker=ticker,
                shares=nums["shares"],
                avgBuyPrice=nums["avgBuyPrice"],
                marketPrice=price,
                marketValue=nums["marketValue"] if nums["marketValue"] is not None else price * nums["shares"],
            )
        )
    # Broker exports carry no company names, so look them up (in parallel, cached) for the new rows.
    if rows:
        with ThreadPoolExecutor(max_workers=_QUOTE_WORKERS) as pool:
            profiles = list(pool.map(_fetch_finviz_profile, [r.ticker for r in rows]))
        for r, p in zip(rows, profiles):
            if p:
                r.name, r.industry = p.name, p.industry
    return InvestingHoldingsImportResponse(rows=rows, skipped=skipped)


@router.get("/capital-entries", response_model=InvestingCapitalEntriesResponse)
def get_capital_entries(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    row = conn.execute(
        "SELECT entries, updated_at FROM investing_capital_entries WHERE user_id = %s",
        (user.id,),
    ).fetchone()
    if not row:
        return InvestingCapitalEntriesResponse(entries=[], updated_at=None)
    entries_raw = row[0] if isinstance(row[0], list) else []
    return InvestingCapitalEntriesResponse(entries=_enrich_entries(entries_raw), updated_at=str(row[1]))


@router.put("/capital-entries", response_model=InvestingCapitalEntriesResponse)
def update_capital_entries(
    payload: InvestingCapitalEntriesUpdateRequest,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "investing_capital_entries", user.id, base_version)
    entries_json = [e.model_dump() for e in payload.entries]
    row = conn.execute(
        """
        INSERT INTO investing_capital_entries(user_id, entries, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id)
        DO UPDATE SET entries = EXCLUDED.entries,
                      updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(entries_json)),
    ).fetchone()
    conn.commit()
    updated_at = str(row[0]) if row else None
    return InvestingCapitalEntriesResponse(entries=_enrich_entries(entries_json), updated_at=updated_at)
