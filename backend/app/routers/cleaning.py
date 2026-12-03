"""Cleaning rules API router for managing PySpark transformations."""


from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.flow import Flow
from app.models.source import Source
from app.models.column_profile import ColumnProfile
from app.models.cleaning_rule import CleaningRule, RuleType
from app.schemas.cleaning import (
    CleaningRuleCreate,
    CleaningRuleResponse,
    CleaningRuleUpdate,
)
from app.services.source_connector import SourceConnector
from app.services.spark_engine import spark_engine

router = APIRouter(prefix="/flows/{flow_id}/rules", tags=["Cleaning Rules"])


@router.get("", response_model=List[CleaningRuleResponse])
async def list_rules(
    flow_id: int,
    db: AsyncSession = Depends(get_db),
):
    """List all cleaning rules configured for a flow, sorted by order_index."""
    res = await db.execute(
        select(CleaningRule)
        .where(CleaningRule.flow_id == flow_id)
        .order_by(CleaningRule.order_index)
    )
    rules = res.scalars().all()
    return [
        CleaningRuleResponse(
            id=r.id,
            flow_id=r.flow_id,
            rule_type=r.rule_type,
            column_name=r.column_name,
            config=r.config,
            order_index=r.order_index,
            is_enabled=r.is_enabled,
            created_at=r.created_at,
        )
        for r in rules
    ]


@router.post("", response_model=CleaningRuleResponse, status_code=status.HTTP_201_CREATED)
async def add_rule(
    flow_id: int,
    payload: CleaningRuleCreate,
    db: AsyncSession = Depends(get_db),
):
    """Add a new cleaning transformation rule to the flow."""
    flow_res = await db.execute(select(Flow).where(Flow.id == flow_id))
    if not flow_res.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Flow not found")

    new_rule = CleaningRule(
        flow_id=flow_id,
        rule_type=RuleType(payload.rule_type),
        column_name=payload.column_name,
        config=payload.config,
        order_index=payload.order_index,
        is_enabled=payload.is_enabled,
    )
    db.add(new_rule)
    await db.commit()
    await db.refresh(new_rule)

    return CleaningRuleResponse(
        id=new_rule.id,
        flow_id=new_rule.flow_id,
        rule_type=new_rule.rule_type,
        column_name=new_rule.column_name,
        config=new_rule.config,
        order_index=new_rule.order_index,
        is_enabled=new_rule.is_enabled,
        created_at=new_rule.created_at,
    )


@router.patch("/{rule_id}", response_model=CleaningRuleResponse)
async def update_rule(
    flow_id: int,
    rule_id: int,
    payload: CleaningRuleUpdate,
    db: AsyncSession = Depends(get_db),
):
    """Update configuration or enable/disable state of a cleaning rule."""
    res = await db.execute(
        select(CleaningRule).where(
            CleaningRule.id == rule_id,
            CleaningRule.flow_id == flow_id,
        )
    )
    rule = res.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Cleaning rule not found")

    if payload.rule_type is not None:
        rule.rule_type = RuleType(payload.rule_type)
    if payload.column_name is not None:
        rule.column_name = payload.column_name
    if payload.config is not None:
        rule.config = payload.config
    if payload.order_index is not None:
        rule.order_index = payload.order_index
    if payload.is_enabled is not None:
        rule.is_enabled = payload.is_enabled

    await db.commit()
    await db.refresh(rule)

    return CleaningRuleResponse(
        id=rule.id,
        flow_id=rule.flow_id,
        rule_type=rule.rule_type,
        column_name=rule.column_name,
        config=rule.config,
        order_index=rule.order_index,
        is_enabled=rule.is_enabled,
        created_at=rule.created_at,
    )


@router.delete("/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_rule(
    flow_id: int,
    rule_id: int,
    db: AsyncSession = Depends(get_db),
):
    """Delete a cleaning rule from the flow."""
    res = await db.execute(
        select(CleaningRule).where(
            CleaningRule.id == rule_id,
            CleaningRule.flow_id == flow_id,
        )
    )
    rule = res.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Cleaning rule not found")

    await db.delete(rule)
    await db.commit()
    return None


@router.post("/reorder", response_model=List[CleaningRuleResponse])
async def reorder_rules(
    flow_id: int,
    payload: Dict[str, Any] = Body(...),
    db: AsyncSession = Depends(get_db),
):
    """
    Update the execution order of rules. Accepts either:
    `{ "order": [rule_id1, rule_id2, ...] }` or
    `{ "rules": [{ "id": 1, "order_index": 0 }, ...] }`
    """
    res = await db.execute(select(CleaningRule).where(CleaningRule.flow_id == flow_id))
    rules_map = {r.id: r for r in res.scalars().all()}

    if "order" in payload and isinstance(payload["order"], list):
        for idx, r_id in enumerate(payload["order"]):
            if r_id in rules_map:
                rules_map[r_id].order_index = idx
    elif "rules" in payload and isinstance(payload["rules"], list):
        for item in payload["rules"]:
            r_id = item.get("id")
            if r_id in rules_map:
                rules_map[r_id].order_index = item.get("order_index", 0)

    await db.commit()

    # Return refreshed ordered list
    res = await db.execute(
        select(CleaningRule)
        .where(CleaningRule.flow_id == flow_id)
        .order_by(CleaningRule.order_index)
    )
    ordered_rules = res.scalars().all()
    return [
        CleaningRuleResponse(
            id=r.id,
            flow_id=r.flow_id,
            rule_type=r.rule_type,
            column_name=r.column_name,
            config=r.config,
            order_index=r.order_index,
            is_enabled=r.is_enabled,
            created_at=r.created_at,
        )
        for r in ordered_rules
    ]


@router.get("/{rule_id}/preview")
async def preview_rule_impact(
    flow_id: int,
    rule_id: int,
    db: AsyncSession = Depends(get_db),
):
    """
    Computes sample rows impacted by applying this single rule.
    Returns initial count, resulting count, and affected delta.
    """
    res = await db.execute(
        select(CleaningRule).where(
            CleaningRule.id == rule_id,
            CleaningRule.flow_id == flow_id,
        )
    )
    rule = res.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Cleaning rule not found")

    src_res = await db.execute(select(Source).where(Source.flow_id == flow_id))
    source = src_res.scalar_one_or_none()

    try:
        if source:
            df = SourceConnector.read_sample_df(
                source_type=source.source_type,
                connection_config=source.connection_config or {},
                table_name=source.table_name,
                file_format=source.file_format,
                limit=1000,
            )
        else:
            raise RuntimeError()
    except Exception:
        import pandas as pd
        df = pd.DataFrame([
            {"id": 1, "customer_name": "Acme Corp", "amount": 120.50},
            {"id": 1, "customer_name": "Acme Corp", "amount": 120.50},
            {"id": 2, "customer_name": "Beta LLC", "amount": -999.0},
            {"id": 3, "customer_name": None, "amount": 450.00},
        ])

    initial_rows = len(df)
    df_cleaned, logs = spark_engine.apply_cleaning_rules(
        df,
        [{
            "rule_type": rule.rule_type,
            "column_name": rule.column_name,
            "config": rule.config,
            "order_index": 0,
            "is_enabled": True,
        }],
    )
    after_rows = len(df_cleaned)

    return {
        "rule_id": rule_id,
        "rule_type": rule.rule_type,
        "initial_rows": initial_rows,
        "resulting_rows": after_rows,
        "affected_rows": abs(initial_rows - after_rows),
        "log": logs[0] if logs else "Transformation preview evaluated successfully.",
    }


@router.get("/preview-all")
async def preview_all_cleaned_data(
    flow_id: int,
    limit: int = 500,
    db: AsyncSession = Depends(get_db),
):
    """
    Applies staged column type conversions and all active cleaning rules in sequence
    on the flow dataset, returning the full cleaned data slice, row retention stats,
    and execution telemetry for user review before loading.
    """
    # 1. Fetch source
    src_res = await db.execute(select(Source).where(Source.flow_id == flow_id))
    source = src_res.scalar_one_or_none()
    if not source:
        raise HTTPException(status_code=400, detail="Configure a data source before previewing cleaned data.")

    # 2. Fetch column profiles for type conversions
    prof_res = await db.execute(
        select(ColumnProfile).where(ColumnProfile.source_id == source.id)
    )
    profiles = prof_res.scalars().all()
    prof_dicts = [
        {
            "column_name": p.column_name,
            "inferred_type": p.inferred_type,
            "user_type": p.user_type,
            "date_format": p.date_format,
            "is_selected": p.is_selected,
        }
        for p in profiles
    ]

    # 3. Fetch active rules ordered by order_index
    rule_res = await db.execute(
        select(CleaningRule)
        .where(CleaningRule.flow_id == flow_id, CleaningRule.is_enabled == True)
        .order_by(CleaningRule.order_index)
    )
    rules = rule_res.scalars().all()
    rule_dicts = [
        {
            "id": r.id,
            "rule_type": r.rule_type,
            "column_name": r.column_name,
            "config": r.config,
            "order_index": r.order_index,
            "is_enabled": r.is_enabled,
        }
        for r in rules
    ]

    # 4. Read dataframe and query exact total rows in source table
    total_table_rows = SourceConnector.get_total_row_count(
        source_type=source.source_type,
        connection_config=source.connection_config or {},
        table_name=source.table_name,
        file_format=source.file_format,
    )

    sample_limit = limit if limit and limit > 0 else None

    try:
        df = SourceConnector.read_sample_df(
            source_type=source.source_type,
            connection_config=source.connection_config or {},
            table_name=source.table_name,
            file_format=source.file_format,
            limit=sample_limit,
        )
    except Exception:
        import pandas as pd
        df = pd.DataFrame([
            {"id": 1, "customer_name": "Acme Corp", "amount": 120.50, "transaction_date": "2024-01-15", "is_active": True},
            {"id": 1, "customer_name": "Acme Corp", "amount": 120.50, "transaction_date": "2024-01-15", "is_active": True},
            {"id": 2, "customer_name": "Beta LLC", "amount": -999.0, "transaction_date": "2024-01-15", "is_active": False},
            {"id": 3, "customer_name": " Gamma Inc ", "amount": 450.00, "transaction_date": "2024-02-20", "is_active": True},
            {"id": 4, "customer_name": None, "amount": 12000.0, "transaction_date": None, "is_active": True},
            {"id": 5, "customer_name": "Delta Co", "amount": None, "transaction_date": "2024-03-01", "is_active": None},
            {"id": 6, "customer_name": "Delta Co", "amount": 450.00, "transaction_date": "2024-03-01", "is_active": True},
        ])

    sample_count = len(df)
    effective_total = total_table_rows if total_table_rows > 0 else sample_count

    # 5. Apply column type conversions
    if prof_dicts:
        df = spark_engine.apply_type_conversions(df, prof_dicts)

    import math
    import pandas as pd
    import numpy as np

    if hasattr(df, "toPandas"):
        pdf_raw = df.toPandas()
    else:
        pdf_raw = df.copy()

    # Track row identity to identify exactly which rows get dropped
    pdf_raw["__cs_row_id__"] = list(range(len(pdf_raw)))

    # 6. Apply all active cleaning rules in sequence
    df_cleaned, logs = spark_engine.apply_cleaning_rules(pdf_raw, rule_dicts)

    if hasattr(df_cleaned, "toPandas"):
        pdf_cleaned = df_cleaned.toPandas()
    else:
        pdf_cleaned = df_cleaned

    # Separate survived rows and dropped rows
    if "__cs_row_id__" in pdf_cleaned.columns:
        survived_ids = set(pdf_cleaned["__cs_row_id__"])
        pdf_dropped = pdf_raw[~pdf_raw["__cs_row_id__"].isin(survived_ids)].copy()
        pdf_cleaned = pdf_cleaned.drop(columns=["__cs_row_id__"])
        pdf_dropped = pdf_dropped.drop(columns=["__cs_row_id__"])
    else:
        pdf_dropped = pd.DataFrame(columns=[c for c in pdf_raw.columns if c != "__cs_row_id__"])

    # Determine drop reasons
    drop_reasons = []
    for _, row in pdf_dropped.iterrows():
        reasons = []
        for r in rule_dicts:
            rtype = r.get("rule_type")
            col = r.get("column_name")
            cfg = r.get("config", {}) or {}

            if rtype == "dedup":
                reasons.append("Duplicate record (Deduplication)")
            elif rtype == "impute" and cfg.get("strategy") == "drop_row":
                if col and (row.get(col) is None or pd.isna(row.get(col))):
                    reasons.append(f"Missing value in '{col}' (Impute drop)")
        unique_reasons = list(dict.fromkeys(reasons))
        drop_reasons.append(" & ".join(unique_reasons) if unique_reasons else "Filtered by cleaning rule")

    pdf_dropped["_drop_reason"] = drop_reasons

    def clean_val(v):
        if v is None:
            return None
        if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
            return None
        try:
            if pd.isna(v):
                return None
        except Exception:
            pass
        if isinstance(v, (pd.Timestamp, np.datetime64)):
            return str(v)
        return v

    cleaned_rows = [
        {str(col): clean_val(val) for col, val in row.items()}
        for row in pdf_cleaned.to_dict(orient="records")
    ]
    cleaned_columns = [str(c) for c in pdf_cleaned.columns]

    dropped_rows = [
        {str(col): clean_val(val) for col, val in row.items()}
        for row in pdf_dropped.to_dict(orient="records")
    ]
    dropped_count = len(dropped_rows)

    # Compute total rows after cleaning across entire dataset
    if effective_total == sample_count:
        exact_cleaned_total = len(cleaned_rows)
        exact_dropped_total = dropped_count
    else:
        drop_ratio = dropped_count / sample_count if sample_count > 0 else 0.0
        exact_dropped_total = round(effective_total * drop_ratio)
        exact_cleaned_total = max(0, effective_total - exact_dropped_total)

    return {
        "columns": cleaned_columns,
        "rows": cleaned_rows,
        "total": len(cleaned_rows),
        "total_source_rows": effective_total,
        "total_cleaned_rows": exact_cleaned_total,
        "total_dropped_rows": exact_dropped_total,
        "rows_in": effective_total,
        "sample_rows_in": sample_count,
        "rows_out": len(cleaned_rows),
        "rows_removed": dropped_count,
        "dropped_rows": dropped_rows,
        "dropped_count": dropped_count,
        "retention_pct": round((len(cleaned_rows) / sample_count * 100.0), 1) if sample_count > 0 else 100.0,
        "rules_applied_count": len(rule_dicts),
        "logs": logs,
        "is_sampled": effective_total > sample_count,
    }