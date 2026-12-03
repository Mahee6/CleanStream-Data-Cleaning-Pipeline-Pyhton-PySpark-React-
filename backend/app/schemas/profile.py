"""Pydantic schemas for Column Profile resources."""

from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field


# ── Response Schemas ──────────────────────────────────────────────────────────

class ColumnProfileResponse(BaseModel):
    """Full column profile as returned to the client."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    source_id: int
    column_name: str
    inferred_type: str
    user_type: Optional[str] = None
    date_format: Optional[str] = None
    null_count: int
    null_percentage: float
    distinct_count: int
    min_value: Optional[str] = None
    max_value: Optional[str] = None
    mean_value: Optional[float] = None
    sample_values: Optional[List[Any]] = None
    is_selected: bool
    created_at: datetime


# ── Request Schemas ───────────────────────────────────────────────────────────

class ColumnProfileUpdate(BaseModel):
    """Partial update for a single column profile."""

    user_type: Optional[str] = Field(
        None,
        max_length=100,
        description="User override type (e.g. 'date', 'integer', 'string')",
    )
    date_format: Optional[str] = Field(
        None,
        max_length=100,
        description="Spark/Java date format string (e.g. 'yyyy-MM-dd')",
    )
    is_selected: Optional[bool] = Field(
        None, description="Whether this column is included in downstream processing"
    )


class StagingConfigRequest(BaseModel):
    """Parameters controlling what data is read during profile and preview calls."""

    sample_rows: int = Field(
        1000, ge=10, le=50_000, description="Number of rows to sample from the source"
    )
