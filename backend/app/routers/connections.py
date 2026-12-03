"""Saved connections API router for reusable credentials management."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.saved_connection import SavedConnection
from app.models.source import SourceType
from app.schemas.connection import (
    SavedConnectionCreate,
    SavedConnectionListResponse,
    SavedConnectionResponse,
    SavedConnectionUpdate,
)
from app.services.source_connector import SourceConnector

router = APIRouter(prefix="/connections", tags=["Saved Connections"])


def _to_response(conn: SavedConnection) -> SavedConnectionResponse:
    return SavedConnectionResponse(
        id=conn.id,
        name=conn.name,
        description=conn.description,
        source_type=conn.source_type.value if hasattr(conn.source_type, 'value') else conn.source_type,
        connection_config=conn.connection_config,
        last_tested_at=conn.last_tested_at,
        last_test_success=conn.last_test_success,
        created_at=conn.created_at,
        updated_at=conn.updated_at,
    )


# ── List ──────────────────────────────────────────────────────────────────────

@router.get("", response_model=SavedConnectionListResponse)
async def list_connections(
    search: Optional[str] = Query(None, description="Filter by name"),
    source_type: Optional[str] = Query(None, description="Filter by source type"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """List all saved connections, optionally filtered by name or type."""
    query = select(SavedConnection)
    count_query = select(func.count(SavedConnection.id))

    if search:
        query = query.where(SavedConnection.name.ilike(f"%{search}%"))
        count_query = count_query.where(SavedConnection.name.ilike(f"%{search}%"))
    if source_type:
        query = query.where(SavedConnection.source_type == SourceType(source_type))
        count_query = count_query.where(SavedConnection.source_type == SourceType(source_type))

    total = (await db.execute(count_query)).scalar() or 0
    query = query.order_by(SavedConnection.created_at.desc())
    query = query.offset(skip).limit(limit)
    rows = (await db.execute(query)).scalars().all()

    return SavedConnectionListResponse(
        total=total,
        items=[_to_response(c) for c in rows],
    )


# ── Create ────────────────────────────────────────────────────────────────────

@router.post("", response_model=SavedConnectionResponse, status_code=status.HTTP_201_CREATED)
async def create_connection(
    payload: SavedConnectionCreate,
    db: AsyncSession = Depends(get_db),
):
    """Save a new reusable connection."""
    # Check duplicate name
    existing = await db.execute(
        select(SavedConnection).where(SavedConnection.name == payload.name)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=409,
            detail=f"A saved connection named '{payload.name}' already exists.",
        )

    conn = SavedConnection(
        name=payload.name,
        description=payload.description,
        source_type=SourceType(payload.source_type),
        connection_config=payload.connection_config,
    )
    db.add(conn)
    await db.commit()
    await db.refresh(conn)
    return _to_response(conn)


# ── Read ──────────────────────────────────────────────────────────────────────

@router.get("/{connection_id}", response_model=SavedConnectionResponse)
async def get_connection(
    connection_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Fetch a single saved connection by ID."""
    res = await db.execute(
        select(SavedConnection).where(SavedConnection.id == connection_id)
    )
    conn = res.scalar_one_or_none()
    if not conn:
        raise HTTPException(status_code=404, detail="Saved connection not found")
    return _to_response(conn)


# ── Update ────────────────────────────────────────────────────────────────────

@router.patch("/{connection_id}", response_model=SavedConnectionResponse)
async def update_connection(
    connection_id: int,
    payload: SavedConnectionUpdate,
    db: AsyncSession = Depends(get_db),
):
    """Partially update a saved connection."""
    res = await db.execute(
        select(SavedConnection).where(SavedConnection.id == connection_id)
    )
    conn = res.scalar_one_or_none()
    if not conn:
        raise HTTPException(status_code=404, detail="Saved connection not found")

    if payload.name is not None:
        # Check for duplicate name (excluding self)
        dup = await db.execute(
            select(SavedConnection).where(
                SavedConnection.name == payload.name,
                SavedConnection.id != connection_id,
            )
        )
        if dup.scalar_one_or_none():
            raise HTTPException(
                status_code=409,
                detail=f"A saved connection named '{payload.name}' already exists.",
            )
        conn.name = payload.name
    if payload.description is not None:
        conn.description = payload.description
    if payload.source_type is not None:
        conn.source_type = SourceType(payload.source_type)
    if payload.connection_config is not None:
        conn.connection_config = payload.connection_config

    await db.commit()
    await db.refresh(conn)
    return _to_response(conn)


# ── Delete ────────────────────────────────────────────────────────────────────

@router.delete("/{connection_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_connection(
    connection_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Delete a saved connection."""
    res = await db.execute(
        select(SavedConnection).where(SavedConnection.id == connection_id)
    )
    conn = res.scalar_one_or_none()
    if not conn:
        raise HTTPException(status_code=404, detail="Saved connection not found")
    await db.delete(conn)
    await db.commit()
    return None


# ── Test Connection ───────────────────────────────────────────────────────────

@router.post("/{connection_id}/test")
async def test_saved_connection(
    connection_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Test connectivity of a saved connection and persist the result."""
    res = await db.execute(
        select(SavedConnection).where(SavedConnection.id == connection_id)
    )
    conn = res.scalar_one_or_none()
    if not conn:
        raise HTTPException(status_code=404, detail="Saved connection not found")

    stype = conn.source_type.value if hasattr(conn.source_type, 'value') else conn.source_type
    cfg = conn.connection_config or {}

    if stype == "azure_blob":
        result = SourceConnector.test_blob_connection(
            connection_string=cfg.get("connection_string", ""),
            container=cfg.get("container", ""),
        )
    else:
        port = cfg.get("port", 3306 if "mysql" in stype else 5432)
        result = SourceConnector.test_db_connection(
            source_type=stype,
            host=cfg.get("host", ""),
            port=port,
            database=cfg.get("database", cfg.get("db", "")),
            user=cfg.get("user", ""),
            password=cfg.get("password", ""),
        )

    conn.last_tested_at = datetime.now(timezone.utc)
    conn.last_test_success = result.get("success", False)
    await db.commit()
    await db.refresh(conn)

    return {
        "success": result.get("success", False),
        "message": result.get("message", ""),
        "connection": _to_response(conn).model_dump(),
    }
