from __future__ import annotations

from pydantic import BaseModel, Field


class CategoryResponse(BaseModel):
    id: int
    name: str
    slug: str


class SubcategoryResponse(BaseModel):
    id: int
    category_id: int
    name: str
    slug: str
    sort_order: int = 0


class SubcategoryReorderRequest(BaseModel):
    ordered_ids: list[int] = Field(min_length=1)

