"""Life → Roadmaps: long plans laid out as topics to tick, as Career's learning roadmap is: the year 2027, sport,
cooking and Romanian.

What each roadmap holds is written in the frontend (front/src/features/life/roadmaps/*.ts); only the progress is
stored here, by roadmap and item id → 1 in progress / 2 done. Ids are kept forever once used, so a new or reworded
item never loses or borrows someone's progress. The 2027 roadmap used to live in Plans as an editable document; it
moved here once its steps settled. The whole document is saved at once."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from psycopg import Connection
from psycopg.types.json import Json
from pydantic import BaseModel, Field, StringConstraints

from app.auth.router import get_conn, get_current_user
from app.auth.schemas import UserResponse
from app.versioning import BaseVersion, check_base_version

router = APIRouter(prefix="/life/roadmaps", tags=["roadmaps"])

Key = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,39}$")]
Progress = Annotated[dict[Key, Literal[1, 2]], Field(max_length=1000)]


class Roadmaps(BaseModel):
    # Roadmap slug → its progress. Slugs aren't fixed here, so a new roadmap needs no backend change.
    progress: dict[Key, Progress] = Field(default_factory=dict, max_length=20)


class RoadmapsResponse(Roadmaps):
    updated_at: str | None = None


@router.get("", response_model=RoadmapsResponse)
def get_roadmaps(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    row = conn.execute("SELECT data, updated_at FROM roadmap_progress WHERE user_id = %s", (user.id,)).fetchone()
    if not row:
        return RoadmapsResponse()
    return RoadmapsResponse(**Roadmaps(**(row[0] if isinstance(row[0], dict) else {})).model_dump(), updated_at=str(row[1]))


@router.put("", response_model=RoadmapsResponse)
def save_roadmaps(
    payload: Roadmaps,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    check_base_version(conn, "roadmap_progress", user.id, base_version)
    row = conn.execute(
        """
        INSERT INTO roadmap_progress(user_id, data, updated_at)
        VALUES (%s, %s, NOW())
        ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
        RETURNING updated_at
        """,
        (user.id, Json(payload.model_dump())),
    ).fetchone()
    conn.commit()
    return RoadmapsResponse(**payload.model_dump(), updated_at=str(row[0]) if row else None)
