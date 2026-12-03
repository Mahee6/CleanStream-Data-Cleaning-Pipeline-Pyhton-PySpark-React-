"""Pydantic schemas for Source resources."""


from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


# ── Request Schemas ───────────────────────────────────────────────────────────

class SourceCreate(BaseModel):
    """Payload to create or replace the source for a flow."""

    source_type: str = Field(
        ..., pattern="^(mysql|postgresql|azure_mysql|azure_blob)$"
    )
    connection_config: Dict[str, Any] = Field(
        ..., description="Connection parameters (host/port/db/user/password or connection_string/container)"
    )
    table_name: Optional[str] = Field(
        None, max_length=255, description="DB table name or blob file path"
    )
    file_format: Optional[str] = Field(
        None, pattern="^(csv|parquet|json)$", description="Required for blob sources"
    )


class SourceUpdate(BaseModel):
    """Partial update for an existing source."""

    source_type: Optional[str] = Field(
        None, pattern="^(mysql|postgresql|azure_mysql|azure_blob)$"
    )
    connection_config: Optional[Dict[str, Any]] = None
    table_name: Optional[str] = Field(None, max_length=255)
    file_format: Optional[str] = Field(None, pattern="^(csv|parquet|json)$")


class TestConnectionRequest(BaseModel):
    """Payload to test a DB or blob connection."""

    source_type: str = Field(
        ..., pattern="^(mysql|postgresql|azure_mysql|azure_blob)$"
    )
    # DB fields
    host: Optional[str] = None
    port: Optional[int] = Field(None, ge=1, le=65535)
    db: Optional[str] = None
    user: Optional[str] = None
    password: Optional[str] = None
    # Blob fields
    connection_string: Optional[str] = None
    container: Optional[str] = None


# ── Response Schemas ──────────────────────────────────────────────────────────

class SourceResponse(BaseModel):
    """Source representation returned to the client."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    flow_id: int
    source_type: str
    connection_config: Dict[str, Any]
    table_name: Optional[str] = None
    file_format: Optional[str] = None
    created_at: datetime


class TestConnectionResponse(BaseModel):
    """Result of a connection test."""

    success: bool
    message: str


class TableListResponse(BaseModel):
    """List of table or blob names."""

    items: list[str]
