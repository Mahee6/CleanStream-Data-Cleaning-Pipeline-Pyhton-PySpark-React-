"""Load configuration and pipeline execution API router."""


from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db, AsyncSessionLocal
from app.models.flow import Flow
from app.models.load_config import LoadConfig, TargetType, WriteMode
from app.models.pipeline_run import PipelineRun, RunStatus
from app.schemas.load import (
    LoadConfigCreate,
    LoadConfigResponse,
    LoadConfigUpdate,
)
from app.schemas.run import PipelineRunResponse, RunListResponse
from app.services.pipeline_runner import PipelineRunner

router = APIRouter(prefix="/flows/{flow_id}", tags=["Load & Execution"])


# ── Load Configuration ────────────────────────────────────────────────────────

@router.get("/load", response_model=LoadConfigResponse)
async def get_load_config(
    flow_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Fetch the target load configuration for a flow."""
    res = await db.execute(select(LoadConfig).where(LoadConfig.flow_id == flow_id))
    cfg = res.scalar_one_or_none()
    if not cfg:
        raise HTTPException(status_code=404, detail="Load target not configured")

    return LoadConfigResponse(
        id=cfg.id,
        flow_id=cfg.flow_id,
        target_type=cfg.target_type,
        connection_config=cfg.connection_config,
        target_table=cfg.target_table,
        write_mode=cfg.write_mode,
        created_at=cfg.created_at,
    )


@router.post("/load", response_model=LoadConfigResponse, status_code=status.HTTP_201_CREATED)
async def create_or_replace_load_config(
    flow_id: int,
    payload: LoadConfigCreate,
    db: AsyncSession = Depends(get_db),
):
    """Save or update target load configuration for a flow."""
    flow_res = await db.execute(select(Flow).where(Flow.id == flow_id))
    if not flow_res.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Flow not found")

    res = await db.execute(select(LoadConfig).where(LoadConfig.flow_id == flow_id))
    existing = res.scalar_one_or_none()

    if existing:
        existing.target_type = TargetType(payload.target_type)
        existing.connection_config = payload.connection_config
        existing.target_table = payload.target_table
        existing.write_mode = WriteMode(payload.write_mode)
        cfg = existing
    else:
        cfg = LoadConfig(
            flow_id=flow_id,
            target_type=TargetType(payload.target_type),
            connection_config=payload.connection_config,
            target_table=payload.target_table,
            write_mode=WriteMode(payload.write_mode),
        )
        db.add(cfg)

    await db.commit()
    await db.refresh(cfg)

    return LoadConfigResponse(
        id=cfg.id,
        flow_id=cfg.flow_id,
        target_type=cfg.target_type,
        connection_config=cfg.connection_config,
        target_table=cfg.target_table,
        write_mode=cfg.write_mode,
        created_at=cfg.created_at,
    )


@router.patch("/load", response_model=LoadConfigResponse)
async def update_load_config(
    flow_id: int,
    payload: LoadConfigUpdate,
    db: AsyncSession = Depends(get_db),
):
    """Partially update target load configuration."""
    res = await db.execute(select(LoadConfig).where(LoadConfig.flow_id == flow_id))
    cfg = res.scalar_one_or_none()
    if not cfg:
        raise HTTPException(status_code=404, detail="Load configuration not found")

    if payload.target_type is not None:
        cfg.target_type = TargetType(payload.target_type)
    if payload.connection_config is not None:
        cfg.connection_config = payload.connection_config
    if payload.target_table is not None:
        cfg.target_table = payload.target_table
    if payload.write_mode is not None:
        cfg.write_mode = WriteMode(payload.write_mode)

    await db.commit()
    await db.refresh(cfg)

    return LoadConfigResponse(
        id=cfg.id,
        flow_id=cfg.flow_id,
        target_type=cfg.target_type,
        connection_config=cfg.connection_config,
        target_table=cfg.target_table,
        write_mode=cfg.write_mode,
        created_at=cfg.created_at,
    )


# ── Pipeline Execution ────────────────────────────────────────────────────────

async def run_pipeline_task(flow_id: int, run_id: int):
    """Background task wrapper for pipeline execution."""
    async with AsyncSessionLocal() as session:
        try:
            await PipelineRunner.execute_flow(flow_id=flow_id, db=session, run_id=run_id)
        except Exception:
            pass


@router.post("/execute", response_model=PipelineRunResponse, status_code=status.HTTP_202_ACCEPTED)
async def execute_pipeline(
    flow_id: int,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Trigger execution of the end-to-end cleaning pipeline."""
    flow_res = await db.execute(select(Flow).where(Flow.id == flow_id))
    if not flow_res.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Flow not found")

    # Create run entry in pending state
    run = PipelineRun(
        flow_id=flow_id,
        status=RunStatus.PENDING,
        logs="Initializing pipeline run...",
    )
    db.add(run)
    await db.commit()
    await db.refresh(run)

    # Launch execution background task
    background_tasks.add_task(run_pipeline_task, flow_id, run.id)

    return PipelineRunResponse(
        id=run.id,
        flow_id=run.flow_id,
        status=run.status,
        started_at=run.started_at,
        completed_at=run.completed_at,
        logs=run.logs,
        rows_in=run.rows_in,
        rows_out=run.rows_out,
        error_message=run.error_message,
        created_at=run.created_at,
    )


@router.get("/runs", response_model=RunListResponse)
async def list_runs(
    flow_id: int,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve execution history for a pipeline."""
    total_res = await db.execute(
        select(func.count(PipelineRun.id)).where(PipelineRun.flow_id == flow_id)
    )
    total = total_res.scalar() or 0

    res = await db.execute(
        select(PipelineRun)
        .where(PipelineRun.flow_id == flow_id)
        .order_by(PipelineRun.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    runs = res.scalars().all()

    return RunListResponse(
        total=total,
        items=[
            PipelineRunResponse(
                id=r.id,
                flow_id=r.flow_id,
                status=r.status,
                started_at=r.started_at,
                completed_at=r.completed_at,
                logs=r.logs,
                rows_in=r.rows_in,
                rows_out=r.rows_out,
                error_message=r.error_message,
                created_at=r.created_at,
            )
            for r in runs
        ],
    )


@router.get("/runs/{run_id}", response_model=PipelineRunResponse)
async def get_run_detail(
    flow_id: int,
    run_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Get detailed telemetry and logs for an execution run."""
    res = await db.execute(
        select(PipelineRun).where(
            PipelineRun.id == run_id,
            PipelineRun.flow_id == flow_id,
        )
    )
    run = res.scalar_one_or_none()
    if not run:
        raise HTTPException(status_code=404, detail="Pipeline run not found")

    return PipelineRunResponse(
        id=run.id,
        flow_id=run.flow_id,
        status=run.status,
        started_at=run.started_at,
        completed_at=run.completed_at,
        logs=run.logs,
        rows_in=run.rows_in,
        rows_out=run.rows_out,
        error_message=run.error_message,
        created_at=run.created_at,
    )