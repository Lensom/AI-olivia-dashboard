"""Helpers shared by the Investing endpoints: parsing numbers and dates, the database connection rule for
outside calls, the broker source, and reading an uploaded CSV / XLSX table."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from collections.abc import Callable
from contextlib import AbstractContextManager, nullcontext
import re

from fastapi import HTTPException
from psycopg import Connection

from app.auth.schemas import UserResponse


def _parse_num(value: str) -> float:
    raw = str(value).strip().replace(" ", "")
    if "," in raw and "." not in raw:
        # Common EU format: 1090,66 -> 1090.66
        raw = raw.replace(",", ".")
    elif "," in raw and "." in raw:
        # Assume commas are thousands separators: 1,090.66 -> 1090.66
        raw = raw.replace(",", "")
    cleaned = "".join(ch for ch in raw if ch.isdigit() or ch in ".-")
    try:
        return float(cleaned) if cleaned else 0.0
    except Exception:
        return 0.0


def _fmt_pct(value: float) -> str:
    return f"{value:.2f}%"


def _parse_date(value: str) -> datetime:
    raw = str(value).strip()
    for fmt in ("%d.%m.%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(raw, fmt)
        except ValueError:
            continue
    return datetime.min


def _date_to_iso(value: str) -> str:
    dt = _parse_date(value)
    if dt != datetime.min:
        return dt.strftime("%Y-%m-%d")
    return datetime.utcnow().strftime("%Y-%m-%d")


def borrowed(conn: Connection) -> Callable[[], AbstractContextManager[Connection]]:
    """For calling a `Db` handler from code that already holds a connection: it uses that one."""
    return lambda: nullcontext(conn)


def get_broker_source() -> Callable[[UserResponse], Any]:
    """Overridden in main.py. Returns a function giving the broker source (Freedom24) for an account whose
    data comes from the broker's API, or None (data from this database, as before)."""
    return lambda user: None


def _live(source_for: Callable[[UserResponse], Any], user: UserResponse, read: Callable[[Any], Any]) -> Any:
    """Data from the broker, or None to fall back to the database (not connected, or the broker is unreachable)."""
    src = source_for(user)
    if src is None:
        return None
    try:
        return read(src)
    except Exception:  # broker down or an unexpected answer: show the saved data rather than an error
        return None


# Broker export columns (case-insensitive) → import field. Share (%), Profit, Growth are derived, so ignored.
_IMPORT_COLUMNS = {
    "ticker": "ticker",
    "qty": "shares",
    "entry price": "avgBuyPrice",
    "price": "marketPrice",
    "value": "marketValue",
}


def _import_number(value: object) -> float | None:
    if isinstance(value, (int, float)):
        return float(value)
    raw = re.sub(r"[\s$]", "", str(value or ""))
    if not raw:
        return None
    if "," in raw and "." not in raw:
        raw = raw.replace(",", ".")
    else:
        raw = raw.replace(",", "")
    try:
        return float(raw)
    except ValueError:
        return None


def _import_ticker(value: object) -> str:
    # "AAPL.US" → "AAPL" (Yahoo quotes use bare US tickers); other exchange suffixes are kept.
    ticker = str(value or "").strip().upper()
    return ticker[:-3] if ticker.endswith(".US") else ticker


def _read_import_table(filename: str, content: bytes) -> list[list[object]]:
    if filename.endswith(".csv"):
        import csv
        import io

        text = content.decode("utf-8-sig", errors="replace")
        dialect = csv.Sniffer().sniff(text[:2048], delimiters=",;\t") if text.strip() else csv.excel
        return [list(r) for r in csv.reader(io.StringIO(text), dialect)]

    import io

    from openpyxl import load_workbook

    try:
        wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Could not read the spreadsheet. Save it as .xlsx.") from exc
    try:
        return [list(r) for r in wb.worksheets[0].iter_rows(values_only=True)]
    finally:
        wb.close()
