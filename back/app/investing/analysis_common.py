"""What every AI analysis shares: the Gemini client, running a structured prompt with its fallbacks,
saving and loading the latest answer, the account's holdings, and small number formatters."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
import logging
import re
from html import unescape
from typing import Any, Literal, TypeVar

from fastapi import HTTPException, Path
from google.genai import errors as genai_errors
from psycopg import Connection
from psycopg.types.json import Json
from pydantic import BaseModel

from app.auth.router import DbFactory
from app.auth.schemas import UserResponse
from app.investing.router import get_holdings
from app.llm.client import AllModelsFailedError, LLMClient, StructuredResult


T = TypeVar("T", bound=BaseModel)


R = TypeVar("R")


logger = logging.getLogger(__name__)


Verdict = Literal["strong_buy", "buy", "hold", "wait", "trim", "avoid"]


Confidence = Literal["low", "medium", "high"]


_NOTES_LIMIT = 3000  # general investing notes sent as context, characters


_TICKER = Path(min_length=1, max_length=20, pattern=r"^[A-Za-z0-9.\-^=]+$")


# The account's data comes through the pages' own endpoints, so the AI sees exactly what the pages show:
# the broker's live numbers when connected, the saved rows otherwise.
BrokerSource = Callable[[UserResponse], Any]


def _from_saved_copy(user: UserResponse, source_for: BrokerSource, *responses: Any) -> bool:
    """A broker is connected, yet at least one of these answers came from the saved rows: it didn't respond."""
    return source_for(user) is not None and any(r.source != "freedom24" for r in responses)


def _account_holdings(db: DbFactory, user: UserResponse, source_for: BrokerSource) -> list[dict[str, Any]]:
    return [h.model_dump() for h in get_holdings(user, db, source_for).holdings]


def get_llm() -> LLMClient | None:
    """Overridden in main.py with the configured client (None when GEMINI_API_KEY is missing)."""
    return None


def _num(text: Any) -> float | None:
    m = re.search(r"[-+]?\d+(?:\.\d+)?", str(text or "").replace(",", ""))
    return float(m.group(0)) if m else None


def _pct(a: float | None, b: float | None) -> str | None:
    """Change from b to a as "+12.3%"."""
    return f"{(a / b - 1) * 100:+.1f}%" if a and b else None


def _usd(v: float | None) -> str | None:
    # Figures go to the model pre-formatted: it quotes them more faithfully than it formats numbers.
    return f"${v:,.2f}" if v else None


def _plain(text: str) -> str:
    """Notes are rich text: keep the words, drop the markup."""
    text = re.sub(r"<(br|/p|/li|/h\d)[^>]*>", "\n", text, flags=re.I)
    text = unescape(re.sub(r"<[^>]+>", "", text))
    return re.sub(r"\n{3,}", "\n\n", text).strip()


async def _run(llm: LLMClient | None, prompt: str, schema: type[T], *, label: str, context: dict[str, Any], system: str) -> StructuredResult[T]:
    """One structured Gemini call."""
    if llm is None:
        raise HTTPException(status_code=503, detail="AI analysis is not configured: set GEMINI_API_KEY in back/.env")
    return await _guarded(llm, label, lambda: llm.structured(prompt, schema, context=context, system_instruction=system))


async def _guarded(llm: LLMClient, label: str, call: Callable[[], Awaitable[R]]) -> R:
    """Runs a Gemini call with the errors turned into messages the page can show."""
    try:
        return await call()
    except AllModelsFailedError as exc:
        logger.error("AI analysis for %s failed: %s", label, exc)
        quota = all(reason.startswith("429") for _, reason in exc.failures)
        raise HTTPException(
            status_code=429 if quota else 502,
            detail="Gemini quota is used up — try again later" if quota else "Gemini couldn't produce an analysis — try again",
        ) from exc
    except genai_errors.APIError as exc:
        logger.error("AI analysis for %s failed: %s", label, exc)
        raise HTTPException(
            status_code=502,
            detail="Gemini rejected the API key — check GEMINI_API_KEY" if exc.code in (401, 403) else f"Gemini error {exc.code}",
        ) from exc
    finally:
        logger.info("AI analysis %s: %s", label, llm.usage.summary())


def _one(conn: Connection, query: str, params: tuple[Any, ...]) -> Any:
    """One row; with `using(db, _one, ...)` the connection is returned right after it."""
    return conn.execute(query, params).fetchone()


def _save(conn: Connection, user_id: int, key: str, data: dict[str, Any]) -> str:
    row = conn.execute(
        """
        INSERT INTO investing_ai_analyses(user_id, ticker, data, created_at)
        VALUES (%s, %s, %s, NOW())
        ON CONFLICT (user_id, ticker) DO UPDATE SET data = EXCLUDED.data, created_at = NOW()
        RETURNING created_at
        """,
        (user_id, key, Json(data)),
    ).fetchone()
    conn.commit()
    return row[0].isoformat()


def _load(conn: Connection, user_id: int, key: str) -> tuple[dict[str, Any], str] | None:
    row = conn.execute(
        "SELECT data, created_at FROM investing_ai_analyses WHERE user_id = %s AND ticker = %s",
        (user_id, key),
    ).fetchone()
    return (row[0], row[1].isoformat()) if row else None


def _money(v: float | None, currency: str = "USD") -> str | None:
    if v is None:
        return None
    sign, a = "-" if v < 0 else "", abs(v)
    text = f"{a / 1e12:.2f}T" if a >= 1e12 else f"{a / 1e9:.2f}B" if a >= 1e9 else f"{a / 1e6:.1f}M" if a >= 1e6 else f"{a:,.2f}"
    return f"{sign}${text}" if currency == "USD" else f"{sign}{text} {currency}"


def _percent_text(v: float | None, signed: bool = False) -> str | None:
    return None if v is None else f"{v:+.1f}%" if signed else f"{v:.1f}%"


def _ratio(v: float | None) -> str | None:
    return None if v is None else f"{v:.1f}"
