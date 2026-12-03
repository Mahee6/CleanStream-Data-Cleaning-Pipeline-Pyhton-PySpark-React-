"""Pydantic schemas for saved connection credentials."""


from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


# ── Request Schemas ───────────────────────────────────────────────────────────

class SavedConnectionCreate(BaseModel):
    """Payload to create a new saved connection."""

    name: str = Field(..., min_length=1, max_length=150, description="Human-friendly label")
    description: Optional[str] = Field(None, max_length=500)
    source_type: str = Field(
        ..., pattern="^(mysql|postgresql|azure_mysql|azure_blob)$"
    )
    connection_config: Dict[str, Any] = Field(
        ..., description="Connection parameters (host/port/db/user/password or connection_string/container)"
    )


class SavedConnectionUpdate(BaseModel):
    """Partial update for a saved connection."""

    name: Optional[str] = Field(None, min_length=1, max_length=150)
    description: Optional[str] = Field(None, max_length=500)
    source_type: Optional[str] = Field(
        None, pattern="^(mysql|postgresql|azure_mysql|azure_blob)$"
    )
    connection_config: Optional[Dict[str, Any]] = None


# ── Response Schemas ──────────────────────────────────────────────────────────

class SavedConnectionResponse(BaseModel):
    """Saved connection returned to the client."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str] = None
    source_type: str
    connection_config: Dict[str, Any]
    last_tested_at: Optional[datetime] = None
    last_test_success: Optional[bool] = None
    created_at: datetime
    updated_at: Optional[datetime] = None


class SavedConnectionListResponse(BaseModel):
    """Paginated list of saved connections."""

    total: int
    items: list[SavedConnectionResponse]
