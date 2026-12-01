"""Life → Plans: a checklist of goals for each year, as the yearly notes on the phone were, since 2020.

A year can also carry a roadmap: the same year laid out month by month, in steps tagged with an area of life
(Health, Money…), grouped into stages. The roadmap's steps are ticked on their own and are not linked to the
checklist's goals: a goal like "80 kg" is one line in the checklist and several steps in the roadmap, and keeping
the two apart is simpler than keeping them in sync. Items nest one level deep, as the notes do
("For me" → "Seiko watch"). The whole document is saved at once, as Purchases does."""

from __future__ import annotations

import re
from typing import Annotated

from fastapi import APIRouter, Depends
from psycopg import Connection
from psycopg.types.json import Json
from pydantic import BaseModel, Field, field_validator

from app.auth.router import get_conn, get_current_user
from app.auth.schemas import UserResponse
from app.versioning import BaseVersion, check_base_version

router = APIRouter(prefix="/life/plans", tags=["plans"])

Id = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


def _strip(v: object) -> object:
    return v.strip() if isinstance(v, str) else v


class SubItem(BaseModel):
    id: Id
    text: str = Field(min_length=1, max_length=500)
    done: bool = False

    # Before the length checks, so a text of only spaces counts as empty.
    @field_validator("text", mode="before")
    @classmethod
    def _trim(cls, v: object) -> object:
        return _strip(v)


class Item(SubItem):
    # One level only: anything nested deeper in an old or pasted document is dropped with the extra keys.
    children: list[SubItem] = Field(default_factory=list, max_length=100)


class Group(BaseModel):
    id: Id
    title: str = Field(default="", max_length=150)  # empty for lines that came before any heading
    items: list[Item] = Field(default_factory=list, max_length=300)

    # Before the length checks, so a title of only spaces counts as empty.
    @field_validator("title", mode="before")
    @classmethod
    def _trim(cls, v: object) -> object:
        return _strip(v)


class Area(BaseModel):
    key: Id
    name: str = Field(min_length=1, max_length=60)
    color: str = "#8f8676"

    @field_validator("color")
    @classmethod
    def _hex(cls, v: str) -> str:
        # The page puts it into a style attribute: only a plain hex colour gets there.
        if not _COLOR.match(v):
            raise ValueError("a colour is #rrggbb")
        return v


class Stage(BaseModel):
    month: int = Field(ge=0, le=11)  # the stage starts before this month (0 = January)
    title: str = Field(min_length=1, max_length=150)


class Step(BaseModel):
    id: Id
    text: str = Field(min_length=1, max_length=300)
    area: str = Field(default="", max_length=40)  # an Area.key; an unknown one shows grey
    done: bool = False

    # Before the length checks, so a text of only spaces counts as empty.
    @field_validator("text", mode="before")
    @classmethod
    def _trim(cls, v: object) -> object:
        return _strip(v)


class Month(BaseModel):
    title: str = Field(default="", max_length=60)  # what the month is about: "Offer", "Moving"
    steps: list[Step] = Field(default_factory=list, max_length=100)


class Roadmap(BaseModel):
    lead: str = Field(default="", max_length=1000)
    finish: str = Field(default="", max_length=300)  # the line at the end of the road
    areas: list[Area] = Field(default_factory=list, max_length=30)
    stages: list[Stage] = Field(default_factory=list, max_length=12)
    # Always twelve, January first, so a step's month is its position.
    months: list[Month] = Field(default_factory=lambda: [Month() for _ in range(12)], min_length=12, max_length=12)


class Year(BaseModel):
    id: Id
    year: int = Field(ge=1900, le=2200)
    title: str = Field(default="", max_length=150)  # the note's own heading, when it had one
    groups: list[Group] = Field(default_factory=list, max_length=50)
    roadmap: Roadmap | None = None


class Plans(BaseModel):
    years: list[Year] = Field(default_factory=list, max_length=100)

    @field_validator("years")
    @classmethod
    def _one_per_year(cls, v: list[Year]) -> list[Year]:
        seen = [y.year for y in v]
        if len(seen) != len(set(seen)):
            raise ValueError("each year can appear only once")
        return v


class PlansResponse(Plans):
    updated_at: str | None = None


@router.get("", response_model=PlansResponse)
def get_plans(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    row = conn.execute("SELECT data, updated_at FROM plan_years WHERE user_id = %s", (user.id,)).fetchone()
    if not row:
        return PlansResponse()
    return PlansResponse(**Plans(**(row[0] if isinstance(row[0], dict) else {})).model_dump(), updated_at=str(row[1]))


@router.put("", response_model=PlansResponse)
def save_plans(
    payload: Plans,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "plan_years", user.id, base_version)
    row = conn.execute(
        """
        INSERT INTO plan_years(user_id, data, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(payload.model_dump())),
    ).fetchone()
    conn.commit()
    return PlansResponse(**payload.model_dump(), updated_at=str(row[0]) if row else None)
