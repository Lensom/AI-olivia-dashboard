"""Life → Plans: a checklist of goals for each year, as the yearly notes on the phone were, since 2020.

The month-by-month roadmap a year used to carry moved to Roadmaps (app/roadmaps/router.py); a "roadmap" left
in an old document is dropped with the other unknown keys on the next save. Items nest one level deep, as the notes do
("For me" → "Seiko watch"). The whole document is saved at once, as Purchases does."""

from __future__ import annotations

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


class Year(BaseModel):
    id: Id
    year: int = Field(ge=1900, le=2200)
    title: str = Field(default="", max_length=150)  # the note's own heading, when it had one
    groups: list[Group] = Field(default_factory=list, max_length=50)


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
