"""Home: the few numbers the section cards show (tasks to do, films watched this year…), in one small answer.

The page used to load the whole Tasks, Games, Cinema and Library documents for nine numbers, which with a few
hundred titles was most of what the home page downloaded. Postgres now hands over only the fields the numbers need,
and the counting is a plain function so it is tested without a database. The year comes from the page, so "this
year" is the owner's, not the server's, around New Year."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from psycopg import Connection
from pydantic import BaseModel

from app.auth.router import get_conn, get_current_user
from app.auth.schemas import UserResponse

router = APIRouter(prefix="/home", tags=["home"])


class LifeSummary(BaseModel):
    todo: int = 0
    in_progress: int = 0
    games_this_year: int = 0


class CinemaSummary(BaseModel):
    watched_this_year: int = 0
    watching: int = 0
    watchlist: int = 0


class LibrarySummary(BaseModel):
    read_this_year: int = 0
    reading: int = 0
    read_total: int = 0


class HomeSummary(BaseModel):
    life: LifeSummary
    cinema: CinemaSummary
    library: LibrarySummary


# One round trip; each column is a list of the fields one card counts, or NULL when nothing is saved. A list field
# that is missing or not a list counts as empty.
_QUERY = """
SELECT
  (SELECT jsonb_agg(e->'status')
     FROM task_boards, jsonb_array_elements(CASE WHEN jsonb_typeof(data->'tasks') = 'array' THEN data->'tasks' ELSE '[]' END) e WHERE user_id = %(u)s),
  (SELECT jsonb_agg(e->'year')
     FROM game_lists, jsonb_array_elements(CASE WHEN jsonb_typeof(data->'games') = 'array' THEN data->'games' ELSE '[]' END) e WHERE user_id = %(u)s),
  (SELECT jsonb_agg(jsonb_build_array(e->'status', e->'view_year'))
     FROM cinema_titles, jsonb_array_elements(CASE WHEN jsonb_typeof(data->'items') = 'array' THEN data->'items' ELSE '[]' END) e WHERE user_id = %(u)s),
  (SELECT jsonb_agg(jsonb_build_array(e->'status', e->'finish_date'))
     FROM library_items, jsonb_array_elements(CASE WHEN jsonb_typeof(data->'items') = 'array' THEN data->'items' ELSE '[]' END) e WHERE user_id = %(u)s)
"""


def summarise(
    tasks: list[Any] | None,
    games: list[Any] | None,
    cinema: list[list[Any]] | None,
    library: list[list[Any]] | None,
    year: int,
) -> HomeSummary:
    """Counts as the section pages do. A missing status means the model's default (a task "todo", a film
    "watched", a book "read"), as an old saved item reads on its own page."""
    task_status = [s or "todo" for s in tasks or []]
    films = [(s or "watched", y) for s, y in cinema or []]
    books = [(s or "read", d or "") for s, d in library or []]
    return HomeSummary(
        life=LifeSummary(
            todo=task_status.count("todo"),
            in_progress=task_status.count("in_progress"),
            games_this_year=sum(1 for y in games or [] if y == year),
        ),
        cinema=CinemaSummary(
            watched_this_year=sum(1 for s, y in films if s != "planned" and y == year),
            watching=sum(1 for s, _ in films if s == "watching"),
            watchlist=sum(1 for s, _ in films if s == "planned"),
        ),
        library=LibrarySummary(
            read_this_year=sum(1 for s, d in books if s == "read" and isinstance(d, str) and d.startswith(str(year))),
            reading=sum(1 for s, _ in books if s == "reading"),
            read_total=sum(1 for s, _ in books if s == "read"),
        ),
    )


@router.get("/summary", response_model=HomeSummary)
def get_summary(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    year: Annotated[int, Query(ge=1970, le=2200)],
):
    row = conn.execute(_QUERY, {"u": user.id}).fetchone()
    return summarise(*(row or (None, None, None, None)), year=year)
