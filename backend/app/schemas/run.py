"""Pydantic schemas for Pipeline Run resources."""


from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class PipelineRunResponse(BaseModel):
    """Pipeline run detail as returned to the client."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    flow_id: int
    status: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    logs: Optional[str] = None
    rows_in: Optional[int] = None
    rows_out: Optional[int] = None
    error_message: Optional[str] = None
    created_at: datetime


class RunListResponse(BaseModel):
    """Paginated list of pipeline runs."""

    total: int
    items: list[PipelineRunResponse]
