"""Life → Roadmaps: long plans laid out as topics to tick: the year 2027, AI learning, fullstack, sport, cooking and
Romanian.

What each roadmap holds is written in the frontend (front/src/features/life/roadmaps/*.ts); only the progress is
stored here, by roadmap and item id → 1 in progress / 2 done. Ids are kept forever once used, so a new or reworded
item never loses or borrows someone's progress. The calendar view also stores the days items were moved to, and each Sunday's review of the
weekly habits (which were kept that week). The 2027 roadmap used to live in Plans as an editable document; it
moved here once its steps settled. The learning roadmap used to be Career's Learning tab, with its progress in the
career document: until this document has a "learning" entry of its own, that progress is read from there, so it shows
here and is saved here with the next change. The whole document is saved at once."""

from __future__ import annotations

import re
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends
from psycopg import Connection
from pydantic import BaseModel, Field, StringConstraints

from app.auth.router import get_conn, get_current_user
from app.auth.schemas import UserResponse
from app.documents import read_document, save_document
from app.versioning import BaseVersion

router = APIRouter(prefix="/life/roadmaps", tags=["roadmaps"])

_ITEM = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")
Key = Annotated[str, StringConstraints(pattern=_ITEM.pattern)]
# The weekly rhythm keeps a tick per habit per day (roadmaps/habits.ts), over a thousand in a year.
Progress = Annotated[dict[Key, Literal[1, 2]], Field(max_length=3000)]
Day = Annotated[str, StringConstraints(pattern=r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$")]
Days = Annotated[dict[Key, Day], Field(max_length=1000)]


class Roadmaps(BaseModel):
    # Roadmap slug → its progress. Slugs aren't fixed here, so a new roadmap needs no backend change.
    progress: dict[Key, Progress] = Field(default_factory=dict, max_length=20)
    # Roadmap slug → item id → the day it was moved to in the calendar. Items have no day of their own: the frontend
    # spreads them over their topic's dates, and only the ones moved by hand are stored here.
    days: dict[Key, Days] = Field(default_factory=dict, max_length=20)
    # The Sunday review of weekly habits: the week's Sunday → habit id → 1 kept / 0 missed. Unmarked habits are absent.
    weeks: Annotated[dict[Day, Annotated[dict[Key, Literal[0, 1]], Field(max_length=50)]], Field(max_length=60)] = Field(default_factory=dict)


class RoadmapsResponse(Roadmaps):
    updated_at: str | None = None


LEARNING = "learning"


def with_career_learning(data: dict[str, Any], career: dict[str, Any] | None) -> dict[str, Any]:
    """The document with the learning roadmap's progress taken from the career document when it has none yet. Only
    entries this model accepts are taken, so an odd one in the old document can't make the page fail to load."""
    progress = data.get("progress") or {}
    old = (career or {}).get("progress")
    if LEARNING in progress or not isinstance(old, dict):
        return data
    kept = {k: v for k, v in old.items() if isinstance(k, str) and _ITEM.match(k) and v in (1, 2)}
    return {**data, "progress": {**progress, LEARNING: kept}} if kept else data


@router.get("", response_model=RoadmapsResponse)
def get_roadmaps(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    data, version = read_document(conn, "roadmap_progress", user.id)
    career = conn.execute("SELECT data FROM career_progress WHERE user_id = %s", (user.id,)).fetchone()
    data = with_career_learning(data or {}, career[0] if career and isinstance(career[0], dict) else None)
    return RoadmapsResponse(**Roadmaps(**data).model_dump(), updated_at=version)


@router.put("", response_model=RoadmapsResponse)
def save_roadmaps(
    payload: Roadmaps,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    version = save_document(conn, "roadmap_progress", user.id, base_version, payload.model_dump())
    return RoadmapsResponse(**payload.model_dump(), updated_at=version)
