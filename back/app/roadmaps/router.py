"""Life → Roadmaps: long plans laid out as topics to tick, as Career's learning roadmap is: the year 2027, sport,
cooking and Romanian.

What each roadmap holds is written in the frontend (front/src/features/life/roadmaps/*.ts); only the progress is
stored here, by roadmap and item id → 1 in progress / 2 done. Ids are kept forever once used, so a new or reworded
item never loses or borrows someone's progress. The calendar view also stores the days items were moved to, and each Sunday's review of the
weekly habits (which were kept that week). The 2027 roadmap used to live in Plans as an editable document; it
moved here once its steps settled. The whole document is saved at once."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from psycopg import Connection
from pydantic import BaseModel, Field, StringConstraints

from app.auth.router import get_conn, get_current_user
from app.auth.schemas import UserResponse
from app.documents import read_document, save_document
from app.versioning import BaseVersion

router = APIRouter(prefix="/life/roadmaps", tags=["roadmaps"])

Key = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,39}$")]
Progress = Annotated[dict[Key, Literal[1, 2]], Field(max_length=1000)]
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


@router.get("", response_model=RoadmapsResponse)
def get_roadmaps(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    data, version = read_document(conn, "roadmap_progress", user.id)
    return RoadmapsResponse(**Roadmaps(**(data or {})).model_dump(), updated_at=version)


@router.put("", response_model=RoadmapsResponse)
def save_roadmaps(
    payload: Roadmaps,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    version = save_document(conn, "roadmap_progress", user.id, base_version, payload.model_dump())
    return RoadmapsResponse(**payload.model_dump(), updated_at=version)
