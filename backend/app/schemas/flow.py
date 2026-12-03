"""Pydantic schemas for data cleaning pipeline flows."""


from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


# ── Request Schemas ───────────────────────────────────────────────────────────

class FlowCreate(BaseModel):
    """Payload to create a new flow."""

    name: str = Field(..., min_length=1, max_length=100, description="Unique flow name")
    description: Optional[str] = Field(None, max_length=500)


class FlowUpdate(BaseModel):
    """Partial update payload for a flow."""

    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=500)
    status: Optional[str] = Field(None, pattern="^(draft|active|paused|archived)$")


# ── Nested / Embedded Schemas ─────────────────────────────────────────────────

class WizardStepStatus(BaseModel):
    """Completion status of each wizard step for a flow."""

    source_configured: bool = False
    profiling_done: bool = False
    rules_configured: bool = False
    load_configured: bool = False


# ── Response Schemas ──────────────────────────────────────────────────────────

class FlowResponse(BaseModel):
    """Full flow representation returned to the client."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str] = None
    status: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    wizard_status: Optional[WizardStepStatus] = None


class FlowListResponse(BaseModel):
    """Paginated list of flows."""

    total: int
    items: list[FlowResponse]
