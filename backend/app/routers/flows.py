"""Flows API router for managing data cleaning pipelines and wizard progression."""


from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.flow import Flow, FlowStatus
from app.models.source import Source
from app.models.column_profile import ColumnProfile
from app.models.cleaning_rule import CleaningRule
from app.models.load_config import LoadConfig
from app.schemas.flow import (
    FlowCreate,
    FlowListResponse,
    FlowResponse,
    FlowUpdate,
    WizardStepStatus,
)

router = APIRouter(prefix="/flows", tags=["Flows"])


async def compute_wizard_status(flow_id: int, db: AsyncSession) -> WizardStepStatus:
    """Calculates completion status of the 4 flow steps."""
    # 1. Source
    src_res = await db.execute(select(Source.id).where(Source.flow_id == flow_id))
    source = src_res.first()
    source_configured = source is not None

    # 2. Profiling
    profiling_done = False
    if source:
        prof_res = await db.execute(
            select(func.count(ColumnProfile.id)).where(ColumnProfile.source_id == source.id)
        )
        profiling_done = (prof_res.scalar() or 0) > 0

    # 3. Rules
    rule_res = await db.execute(
        select(func.count(CleaningRule.id)).where(CleaningRule.flow_id == flow_id)
    )
    rules_configured = (rule_res.scalar() or 0) > 0

    # 4. Load
    load_res = await db.execute(
        select(LoadConfig.id).where(LoadConfig.flow_id == flow_id)
    )
    load_configured = load_res.first() is not None

    return WizardStepStatus(
        source_configured=source_configured,
        profiling_done=profiling_done,
        rules_configured=rules_configured,
        load_configured=load_configured,
    )


@router.get("", response_model=FlowListResponse)
async def list_flows(
    search: Optional[str] = Query(None, description="Search by flow name"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve all pipeline flows with current wizard step progress."""
    query = select(Flow)
    if search:
        query = query.where(Flow.name.ilike(f"%{search}%"))

    # Count total
    count_query = select(func.count(Flow.id))
    if search:
        count_query = count_query.where(Flow.name.ilike(f"%{search}%"))
    total_res = await db.execute(count_query)
    total = total_res.scalar() or 0

    # Get items
    query = query.order_by(Flow.created_at.desc()).offset(skip).limit(limit)
    res = await db.execute(query)
    flows = res.scalars().all()

    items = []
    for f in flows:
        w_status = await compute_wizard_status(f.id, db)
        items.append(
            FlowResponse(
                id=f.id,
                name=f.name,
                description=f.description,
                status=f.status,
                created_at=f.created_at,
                updated_at=f.updated_at,
                wizard_status=w_status,
            )
        )

    return FlowListResponse(total=total, items=items)


@router.post("", response_model=FlowResponse, status_code=status.HTTP_201_CREATED)
async def create_flow(
    payload: FlowCreate,
    db: AsyncSession = Depends(get_db),
):
    """Create a new pipeline flow."""
    new_flow = Flow(
        name=payload.name,
        description=payload.description,
        status=FlowStatus.DRAFT,
    )
    db.add(new_flow)
    await db.commit()
    await db.refresh(new_flow)

    w_status = await compute_wizard_status(new_flow.id, db)
    return FlowResponse(
        id=new_flow.id,
        name=new_flow.name,
        description=new_flow.description,
        status=new_flow.status,
        created_at=new_flow.created_at,
        updated_at=new_flow.updated_at,
        wizard_status=w_status,
    )


@router.get("/{flow_id}", response_model=FlowResponse)
async def get_flow(
    flow_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Fetch details of a single flow."""
    res = await db.execute(select(Flow).where(Flow.id == flow_id))
    flow = res.scalar_one_or_none()
    if not flow:
        raise HTTPException(status_code=404, detail="Flow not found")

    w_status = await compute_wizard_status(flow.id, db)
    return FlowResponse(
        id=flow.id,
        name=flow.name,
        description=flow.description,
        status=flow.status,
        created_at=flow.created_at,
        updated_at=flow.updated_at,
        wizard_status=w_status,
    )


@router.patch("/{flow_id}", response_model=FlowResponse)
async def update_flow(
    flow_id: int,
    payload: FlowUpdate,
    db: AsyncSession = Depends(get_db),
):
    """Partially update a flow."""
    res = await db.execute(select(Flow).where(Flow.id == flow_id))
    flow = res.scalar_one_or_none()
    if not flow:
        raise HTTPException(status_code=404, detail="Flow not found")

    if payload.name is not None:
        flow.name = payload.name
    if payload.description is not None:
        flow.description = payload.description
    if payload.status is not None:
        flow.status = FlowStatus(payload.status)

    await db.commit()
    await db.refresh(flow)

    w_status = await compute_wizard_status(flow.id, db)
    return FlowResponse(
        id=flow.id,
        name=flow.name,
        description=flow.description,
        status=flow.status,
        created_at=flow.created_at,
        updated_at=flow.updated_at,
        wizard_status=w_status,
    )


@router.delete("/{flow_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_flow(
    flow_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Delete a flow and cascade its associated configurations."""
    res = await db.execute(select(Flow).where(Flow.id == flow_id))
    flow = res.scalar_one_or_none()
    if not flow:
        raise HTTPException(status_code=404, detail="Flow not found")

    await db.delete(flow)
    await db.commit()
    return None


@router.get("/{flow_id}/status", response_model=WizardStepStatus)
async def get_flow_step_status(
    flow_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Return step completion status for the wizard navigation."""
    res = await db.execute(select(Flow).where(Flow.id == flow_id))
    flow = res.scalar_one_or_none()
    if not flow:
        raise HTTPException(status_code=404, detail="Flow not found")

    return await compute_wizard_status(flow.id, db)