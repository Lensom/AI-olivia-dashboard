from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from psycopg import Connection
from pydantic import BaseModel, Field

from app.auth.router import get_current_user, get_conn
from app.auth.schemas import UserResponse
from app.documents import read_document, save_document
from app.versioning import BaseVersion


router = APIRouter(prefix="/games", tags=["games"])


class Game(BaseModel):
    id: str
    title: str = Field(default="", max_length=300)
    year: int | None = Field(default=None, ge=1970, le=2100)  # year you finished it, when you remember
    added_at: str = ""  # ISO date


class GameList(BaseModel):
    games: list[Game] = Field(default_factory=list)


class GameListResponse(GameList):
    updated_at: str | None = None


@router.get("", response_model=GameListResponse)
def get_games(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    data, version = read_document(conn, "game_lists", user.id)
    return GameListResponse(**GameList(**(data or {})).model_dump(), updated_at=version)


@router.put("", response_model=GameListResponse)
def update_games(
    payload: GameList,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    version = save_document(conn, "game_lists", user.id, base_version, payload.model_dump())
    return GameListResponse(**payload.model_dump(), updated_at=version)
