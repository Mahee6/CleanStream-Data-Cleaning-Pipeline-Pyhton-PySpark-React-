"""Sources API router for raw ingestion connection configuration and testing."""


from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.flow import Flow
from app.models.source import Source, SourceType, FileFormat
from app.schemas.source import (
    SourceCreate,
    SourceResponse,
    SourceUpdate,
    TableListResponse,
    TestConnectionRequest,
    TestConnectionResponse,
)
from app.services.source_connector import SourceConnector

router = APIRouter(tags=["Sources"])


# ── Flow Source Configuration ─────────────────────────────────────────────────

@router.get("/flows/{flow_id}/source", response_model=SourceResponse)
async def get_flow_source(
    flow_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Get the source configuration for a flow."""
    res = await db.execute(select(Source).where(Source.flow_id == flow_id))
    source = res.scalar_one_or_none()
    if not source:
        raise HTTPException(status_code=404, detail="Source not configured for this flow")

    return SourceResponse(
        id=source.id,
        flow_id=source.flow_id,
        source_type=source.source_type,
        connection_config=source.connection_config,
        table_name=source.table_name,
        file_format=source.file_format,
        created_at=source.created_at,
    )


@router.post("/flows/{flow_id}/source", response_model=SourceResponse, status_code=status.HTTP_201_CREATED)
async def create_or_replace_source(
    flow_id: int,
    payload: SourceCreate,
    db: AsyncSession = Depends(get_db),
):
    """Create or overwrite the source configuration for a flow."""
    # Check flow exists
    flow_res = await db.execute(select(Flow).where(Flow.id == flow_id))
    if not flow_res.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Flow not found")

    # Check if source already exists
    src_res = await db.execute(select(Source).where(Source.flow_id == flow_id))
    existing_source = src_res.scalar_one_or_none()

    if existing_source:
        existing_source.source_type = SourceType(payload.source_type)
        existing_source.connection_config = payload.connection_config
        existing_source.table_name = payload.table_name
        existing_source.file_format = FileFormat(payload.file_format) if payload.file_format else None
        source = existing_source
    else:
        source = Source(
            flow_id=flow_id,
            source_type=SourceType(payload.source_type),
            connection_config=payload.connection_config,
            table_name=payload.table_name,
            file_format=FileFormat(payload.file_format) if payload.file_format else None,
        )
        db.add(source)

    await db.commit()
    await db.refresh(source)

    return SourceResponse(
        id=source.id,
        flow_id=source.flow_id,
        source_type=source.source_type,
        connection_config=source.connection_config,
        table_name=source.table_name,
        file_format=source.file_format,
        created_at=source.created_at,
    )


@router.patch("/flows/{flow_id}/source", response_model=SourceResponse)
async def update_source(
    flow_id: int,
    payload: SourceUpdate,
    db: AsyncSession = Depends(get_db),
):
    """Partially update source configuration."""
    src_res = await db.execute(select(Source).where(Source.flow_id == flow_id))
    source = src_res.scalar_one_or_none()
    if not source:
        raise HTTPException(status_code=404, detail="Source not configured for this flow")

    if payload.source_type is not None:
        source.source_type = SourceType(payload.source_type)
    if payload.connection_config is not None:
        source.connection_config = payload.connection_config
    if payload.table_name is not None:
        source.table_name = payload.table_name
    if payload.file_format is not None:
        source.file_format = FileFormat(payload.file_format)

    await db.commit()
    await db.refresh(source)

    return SourceResponse(
        id=source.id,
        flow_id=source.flow_id,
        source_type=source.source_type,
        connection_config=source.connection_config,
        table_name=source.table_name,
        file_format=source.file_format,
        created_at=source.created_at,
    )


# ── Testing & Discovery Endpoints ─────────────────────────────────────────────

@router.post("/sources/test-connection", response_model=TestConnectionResponse)
async def test_connection(payload: TestConnectionRequest):
    """Live connectivity test for databases or Azure Blob Storage."""
    if payload.source_type == "azure_blob":
        if not payload.connection_string or not payload.container:
            return TestConnectionResponse(
                success=False,
                message="connection_string and container are required for Azure Blob Storage.",
            )
        result = SourceConnector.test_blob_connection(
            connection_string=payload.connection_string,
            container=payload.container,
        )
        return TestConnectionResponse(**result)

    else:
        if not payload.host or not payload.user or not payload.db:
            return TestConnectionResponse(
                success=False,
                message="host, user, and db are required to test database connectivity.",
            )
        port = payload.port or (3306 if "mysql" in payload.source_type else 5432)
        result = SourceConnector.test_db_connection(
            source_type=payload.source_type,
            host=payload.host,
            port=port,
            database=payload.db,
            user=payload.user,
            password=payload.password or "",
        )
        return TestConnectionResponse(**result)


@router.get("/sources/tables", response_model=TableListResponse)
async def list_tables(
    source_type: str = Query(...),
    host: str = Query(...),
    port: int = Query(3306),
    db: str = Query(...),
    user: str = Query(...),
    password: Optional[str] = Query(""),
):
    """List tables from a connected database."""
    try:
        tables = SourceConnector.list_tables(
            source_type=source_type,
            host=host,
            port=port,
            database=db,
            user=user,
            password=password or "",
        )
        return TableListResponse(items=tables)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/sources/blobs", response_model=TableListResponse)
async def list_blobs(
    connection_string: str = Query(...),
    container: str = Query(...),
    prefix: Optional[str] = Query(""),
):
    """List data files from an Azure Blob container."""
    try:
        blobs = SourceConnector.list_blobs(
            connection_string=connection_string,
            container=container,
            prefix=prefix or "",
        )
        return TableListResponse(items=blobs)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))