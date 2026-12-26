"""Cinematography → IMDb Top 250: the chart, to see how much of it you've watched.

The places come from a dated copy (top250_list.py says why); the rating and votes are today's, from IMDb's daily
dataset. TMDB adds the poster and the title in your language. Which films you've seen is worked out in the browser
from your own list, so this answer is the same for everyone and holds nothing of yours."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import cache
from app.auth.router import get_current_user
from app.auth.schemas import UserResponse
from app.cinema.router import _ANIMATION_GENRE, Language, _imdb_lookup, _img, _tmdb_get, get_tmdb_key
from app.cinema.top250_list import AS_OF, TOP_250
from app.logs import source_failed

router = APIRouter(prefix="/cinema/top250", tags=["cinema"])

_FILM_TTL = timedelta(days=30)  # a poster or a translated title hardly ever changes
_GIVE_UP_AFTER = 5  # failed lookups out of 250: TMDB is down, and waiting out every timeout would take minutes


class TopFilm(BaseModel):
    rank: int
    imdb_id: str
    title: str  # in your TMDB language, or English when TMDB doesn't have it
    original_title: str = ""
    english_title: str = ""  # as on IMDb's chart, so a search in English finds it too
    year: int
    imdb_rating: float
    imdb_votes: int | None = None
    tmdb_id: int | None = None
    poster: str = ""
    overview: str = ""
    animation: bool = False


class TopFilms(BaseModel):
    as_of: str  # ISO date of the chart's places
    films: list[TopFilm] = Field(default_factory=list)


def _tmdb_films(key: str, language: str) -> dict[str, dict]:
    """TMDB's facts by IMDb id, 250 lookups the first time and one query after. A film TMDB doesn't know is stored
    as {}; one whose lookup failed is left out and asked for again next time."""
    if not key:
        return {}
    ids = [row[0] for row in TOP_250]
    cache_key = lambda i: f"tmdb:find:{i}:{language}"  # noqa: E731
    stored = cache.get_many([cache_key(i) for i in ids], _FILM_TTL)
    found = {i: stored[cache_key(i)] for i in ids if isinstance(stored.get(cache_key(i)), dict)}
    failures: list[str] = []

    def one(imdb_id: str) -> dict | None:
        if len(failures) >= _GIVE_UP_AFTER:
            return None
        try:
            hits = _tmdb_get(key, f"/find/{imdb_id}", {"external_source": "imdb_id", "language": language}).get("movie_results") or []
        except HTTPException as exc:
            if exc.status_code == 404:
                return {}
            failures.append(imdb_id)
            source_failed("TMDB", str(exc.detail))
            return None
        if not hits:
            return {}
        m = hits[0]
        return {
            "tmdb_id": int(m["id"]),
            "title": m.get("title") or "",
            "original_title": m.get("original_title") or "",
            "poster": _img(m.get("poster_path"), "w342"),
            "overview": m.get("overview") or "",
            "animation": _ANIMATION_GENRE in (m.get("genre_ids") or []),
        }

    missing = [i for i in ids if i not in found]
    with ThreadPoolExecutor(max_workers=10) as pool:
        fetched = {i: f for i, f in zip(missing, pool.map(one, missing)) if f is not None}
    cache.put_many({cache_key(i): f for i, f in fetched.items()})
    return found | fetched


@router.get("", response_model=TopFilms)
def top_250(
    user: Annotated[UserResponse, Depends(get_current_user)],
    language: Language,
    tmdb_key: Annotated[str, Depends(get_tmdb_key)],
):
    facts = _tmdb_films(tmdb_key, language)
    ratings = _imdb_lookup([row[0] for row in TOP_250])
    films = []
    for rank, (imdb_id, title, year, rating) in enumerate(TOP_250, start=1):
        fact = facts.get(imdb_id) or {}
        today = ratings.get(imdb_id)
        films.append(
            TopFilm(
                **{**fact, "title": fact.get("title") or title},
                rank=rank,
                imdb_id=imdb_id,
                english_title=title,
                year=year,
                imdb_rating=today[0] if today else rating,
                imdb_votes=today[1] if today else None,
            )
        )
    return TopFilms(as_of=AS_OF, films=films)
