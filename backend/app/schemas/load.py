"""Pydantic schemas for destination load configurations."""


from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


# ── Request Schemas ───────────────────────────────────────────────────────────

class LoadConfigCreate(BaseModel):
    """Payload to create a load configuration for a flow."""

    target_type: str = Field(
        ..., pattern="^(mysql|postgresql|azure_mysql|azure_blob|csv_download)$"
    )
    connection_config: Optional[Dict[str, Any]] = Field(
        None,
        description="Required for DB/blob targets; omit for csv_download",
    )
    target_table: Optional[str] = Field(
        None, max_length=255, description="Target table name (DB targets) or blob path (blob target)"
    )
    write_mode: str = Field("overwrite", pattern="^(overwrite|append)$")


class LoadConfigUpdate(BaseModel):
    """Partial update for load configuration."""

    target_type: Optional[str] = Field(
        None, pattern="^(mysql|postgresql|azure_mysql|azure_blob|csv_download)$"
    )
    connection_config: Optional[Dict[str, Any]] = None
    target_table: Optional[str] = Field(None, max_length=255)
    write_mode: Optional[str] = Field(None, pattern="^(overwrite|append)$")


# ── Response Schemas ──────────────────────────────────────────────────────────

class LoadConfigResponse(BaseModel):
    """Load config as returned to the client."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    flow_id: int
    target_type: str
    connection_config: Optional[Dict[str, Any]] = None
    target_table: Optional[str] = None
    write_mode: str
    created_at: datetime
