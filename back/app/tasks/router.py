from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from psycopg import Connection
from pydantic import BaseModel, Field

from app.auth.router import get_current_user, get_conn
from app.auth.schemas import UserResponse
from app.documents import read_document, save_document
from app.versioning import BaseVersion


router = APIRouter(prefix="/tasks", tags=["tasks"])

TaskStatus = Literal["todo", "hold", "in_progress", "completed"]


class Task(BaseModel):
    id: str
    title: str = Field(default="", max_length=500)
    status: TaskStatus = "todo"
    created_at: str = ""  # ISO timestamp
    completed_at: str = ""
    # The day it's for, if any: it then shows in the roadmaps' calendar and on Home.
    due: str = Field(default="", pattern=r"^(\d{4}-\d{2}-\d{2})?$")


class TaskBoard(BaseModel):
    # Order within a column is the order of this list.
    tasks: list[Task] = Field(default_factory=list)


class TaskBoardResponse(TaskBoard):
    updated_at: str | None = None


@router.get("", response_model=TaskBoardResponse)
def get_tasks(
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
):
    data, version = read_document(conn, "task_boards", user.id)
    return TaskBoardResponse(**TaskBoard(**(data or {})).model_dump(), updated_at=version)


@router.put("", response_model=TaskBoardResponse)
def update_tasks(
    payload: TaskBoard,
    user: Annotated[UserResponse, Depends(get_current_user)],
    conn: Annotated[Connection, Depends(get_conn)],
    base_version: BaseVersion = None,
):
    version = save_document(conn, "task_boards", user.id, base_version, payload.model_dump())
    return TaskBoardResponse(**payload.model_dump(), updated_at=version)
