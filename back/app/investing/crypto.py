"""Crypto: the buys you made, UAH→USD funding and the BTC / ETH target split.

The buys are the source of truth. How many coins you hold is their sum, so there is nothing to keep in step by hand.
Older documents kept one row per date with BTC and ETH side by side (`purchase_rows`) and typed-in quantities
(`holdings`); they are read as buys until the first save writes `trades`. The old keys stay in the stored document
untouched, as a copy of what was there before.

A Binance "Spot Order History" export can be imported. Each order carries its number, so importing the same file
twice adds nothing; a buy typed by hand earlier (same coin, same day, about the same dollars) is replaced by the
exact numbers from the file instead of being counted twice.
"""

from __future__ import annotations

import csv
import io
import re
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

# Stablecoins Binance quotes against: a trade in one of them is a trade in dollars.
_USD_QUOTES = ("FDUSD", "USDT", "USDC", "BUSD", "TUSD", "USDP", "DAI", "USD")

COIN_NAMES = {"BTC": "Bitcoin", "ETH": "Ethereum", "SOL": "Solana", "BNB": "BNB", "XRP": "XRP", "ADA": "Cardano",
              "DOGE": "Dogecoin", "DOT": "Polkadot", "AVAX": "Avalanche", "LINK": "Chainlink", "TON": "Toncoin"}


class CryptoTrade(BaseModel):
    """One buy: `usd` paid for `amount` coins at `price`."""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(default="", max_length=64)
    date: str = Field(default="", max_length=20)  # YYYY-MM-DD
    coin: str = Field(default="", max_length=20)
    amount: float = Field(default=0, ge=0, le=1e12)
    price: float = Field(default=0, ge=0, le=1e12)
    usd: float = Field(default=0, ge=0, le=1e12)
    # Exchange order number: an imported order is never added twice.
    ref: str = Field(default="", max_length=64)

    @field_validator("coin")
    @classmethod
    def _coin(cls, v: str) -> str:
        return re.sub(r"-USD$", "", v.strip().upper())[:12]


def parse_num(value: object) -> float:
    """Numbers as people type them: "96 785,45", "96,785.45" or "0.0642ETH"."""
    raw = re.sub(r"\s", "", str(value or ""))
    if "," in raw and "." not in raw:
        raw = raw.replace(",", ".")
    elif "," in raw:
        raw = raw.replace(",", "")
    raw = re.sub(r"[^0-9.\-]", "", raw)
    try:
        return float(raw) if raw else 0.0
    except ValueError:
        return 0.0


def iso_date(value: str) -> str:
    raw = str(value or "").strip()
    for fmt in ("%Y-%m-%d", "%d.%m.%Y", "%Y-%m-%d %H:%M:%S", "%d-%m-%Y"):
        try:
            return datetime.strptime(raw, fmt).date().isoformat()
        except ValueError:
            continue
    return raw[:10]


def normalize_trade(t: CryptoTrade) -> CryptoTrade:
    """Fills the one number that can be worked out from the other two, so a buy needs only two of them."""
    amount, price, usd = t.amount, t.price, t.usd
    if amount <= 0 and usd > 0 and price > 0:
        amount = usd / price
    if price <= 0 and usd > 0 and amount > 0:
        price = usd / amount
    if usd <= 0 and amount > 0 and price > 0:
        usd = amount * price
    return t.model_copy(update={
        "id": t.id.strip() or str(uuid.uuid4()),
        "date": iso_date(t.date),
        "amount": amount,
        "price": price,
        "usd": usd,
        "ref": t.ref.strip(),
    })


def sort_trades(trades: list[CryptoTrade]) -> list[CryptoTrade]:
    return sorted(trades, key=lambda t: (t.date, t.coin))


def trades_from_purchase_rows(rows: list) -> list[CryptoTrade]:
    """Reads the old per-date rows (BTC and ETH columns side by side) as separate buys."""
    trades: list[CryptoTrade] = []
    for r in rows:
        if not isinstance(r, dict):
            continue
        for coin in ("BTC", "ETH"):
            usd = parse_num(r.get(f"{coin.lower()}_usd"))
            price = parse_num(r.get(f"{coin.lower()}_price"))
            if usd <= 0 or price <= 0:
                continue
            trades.append(normalize_trade(CryptoTrade(
                id=f"{r.get('id') or uuid.uuid4()}-{coin.lower()}", date=str(r.get("date", "")), coin=coin, usd=usd,
                price=price,
            )))
    return sort_trades(trades)


def trades_from_doc(data: dict) -> list[CryptoTrade]:
    if isinstance(data.get("trades"), list):
        return sort_trades([normalize_trade(CryptoTrade(**t)) for t in data["trades"] if isinstance(t, dict)])
    raw = data.get("purchase_rows")
    return trades_from_purchase_rows(raw if isinstance(raw, list) else [])


def holdings_from_trades(trades: list[CryptoTrade]) -> list[dict]:
    """Coins held = everything bought, biggest spend first. Exchange fees taken in the coin aren't subtracted."""
    amounts: dict[str, float] = {}
    spent: dict[str, float] = {}
    for t in trades:
        if not t.coin or t.amount <= 0:
            continue
        amounts[t.coin] = amounts.get(t.coin, 0) + t.amount
        spent[t.coin] = spent.get(t.coin, 0) + t.usd
    return [
        {"id": coin, "symbol": coin, "name": COIN_NAMES.get(coin, coin), "quantity": f"{amounts[coin]:.8f}"}
        for coin in sorted(amounts, key=lambda c: -spent[c])
    ]


def _usd_pair_coin(pair: str) -> str:
    p = pair.strip().upper()
    for q in _USD_QUOTES:
        if p.endswith(q) and len(p) > len(q):
            return p[: -len(q)]
    return ""


def parse_binance_orders(text: str) -> tuple[list[CryptoTrade], int]:
    """Filled buys for dollars from a Binance Spot Order History CSV, and how many rows were left out
    (sells, cancelled orders, coin-for-coin trades)."""
    rows = list(csv.reader(io.StringIO(text.lstrip("﻿"))))
    if not rows:
        return [], 0
    # The export has two "Time" columns (placed, then filled) and footnote marks in names ("Type¹").
    header = [re.sub(r"[^a-z ]", "", h.strip().lower()).strip() for h in rows[0]]

    def col(name: str) -> int:
        if name not in header:
            raise ValueError(f'Not a Binance order history file: no "{name}" column.')
        return header.index(name)

    i_time, i_no, i_pair, i_side = col("time"), col("orderno"), col("pair"), col("side")
    i_exec, i_avg, i_total, i_status = col("executed"), col("average price"), col("trading total"), col("status")

    trades: list[CryptoTrade] = []
    skipped = 0
    for r in rows[1:]:
        if len(r) <= max(i_time, i_no, i_pair, i_side, i_exec, i_avg, i_total, i_status) or not any(c.strip() for c in r):
            continue
        coin = _usd_pair_coin(r[i_pair])
        amount, usd = parse_num(r[i_exec]), parse_num(r[i_total])
        if (r[i_side].strip().upper() != "BUY" or r[i_status].strip().upper() != "FILLED"
                or not coin or amount <= 0 or usd <= 0):
            skipped += 1
            continue
        trades.append(normalize_trade(CryptoTrade(
            date=r[i_time].strip()[:10], coin=coin, amount=amount, price=parse_num(r[i_avg]), usd=usd,
            ref=r[i_no].strip(),
        )))
    return trades, skipped


def _same_buy(a: CryptoTrade, b: CryptoTrade) -> bool:
    return a.coin == b.coin and a.date == b.date and abs(a.usd - b.usd) <= max(1.0, 0.03 * max(a.usd, b.usd))


def merge_imported(existing: list[CryptoTrade], imported: list[CryptoTrade]) -> tuple[list[CryptoTrade], dict[str, int]]:
    """Adds new orders, replaces a hand-typed copy of the same buy with the exact one, skips orders already there."""
    result = list(existing)
    refs = {t.ref for t in existing if t.ref}
    added = updated = already = 0
    for t in imported:
        if t.ref in refs:
            already += 1
            continue
        match = next((i for i, e in enumerate(result) if not e.ref and _same_buy(e, t)), None)
        if match is None:
            result.append(t)
            added += 1
        else:
            result[match] = t.model_copy(update={"id": result[match].id})
            updated += 1
        refs.add(t.ref)
    return sort_trades(result), {"added": added, "updated": updated, "already": already}
