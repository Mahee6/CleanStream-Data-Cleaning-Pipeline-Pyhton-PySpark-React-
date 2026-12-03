"""Pydantic schemas for data cleaning rules."""


from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


# ── Request Schemas ───────────────────────────────────────────────────────────

class CleaningRuleCreate(BaseModel):
    """Payload to add a new cleaning rule to a flow."""

    rule_type: str = Field(
        ..., pattern="^(dedup|impute|outlier|type_cast|standardize)$"
    )
    column_name: Optional[str] = Field(
        None,
        max_length=255,
        description="Target column; omit to apply globally where relevant",
    )
    config: Dict[str, Any] = Field(
        ...,
        description=(
            "Rule-specific configuration:\n"
            "  dedup: {subset: [col, ...]}\n"
            "  impute: {column: str, strategy: mean|median|mode|constant|ffill, value: any}\n"
            "  outlier: {column: str, method: iqr|zscore, action: cap|drop, threshold: float}\n"
            "  type_cast: {column: str, target_type: str, date_format: str}\n"
            "  standardize: {column: str, operations: [trim|upper|lower|regex_replace], "
            "pattern: str, replacement: str}"
        ),
    )
    order_index: int = Field(0, ge=0, description="Execution order (ascending)")
    is_enabled: bool = Field(True)


class CleaningRuleUpdate(BaseModel):
    """Partial update for an existing cleaning rule."""

    rule_type: Optional[str] = Field(
        None, pattern="^(dedup|impute|outlier|type_cast|standardize)$"
    )
    column_name: Optional[str] = Field(None, max_length=255)
    config: Optional[Dict[str, Any]] = None
    order_index: Optional[int] = Field(None, ge=0)
    is_enabled: Optional[bool] = None


class RuleReorderItem(BaseModel):
    """Single item in a reorder request."""

    id: int
    order_index: int = Field(..., ge=0)


class RuleReorderRequest(BaseModel):
    """Bulk reorder payload — list of {id, order_index} pairs."""

    rules: list[RuleReorderItem] = Field(..., min_length=1)


# ── Response Schemas ──────────────────────────────────────────────────────────

class CleaningRuleResponse(BaseModel):
    """Cleaning rule as returned to the client."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    flow_id: int
    rule_type: str
    column_name: Optional[str] = None
    config: Dict[str, Any]
    order_index: int
    is_enabled: bool
    created_at: datetime
