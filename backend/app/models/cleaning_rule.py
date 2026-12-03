"""SQLAlchemy ORM model for CleaningRule."""

from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, JSON, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class RuleType(str, enum.Enum):
    dedup = "dedup"
    impute = "impute"
    outlier = "outlier"
    type_cast = "type_cast"
    standardize = "standardize"


class CleaningRule(Base):
    """Data-cleaning transformation rule applied during pipeline execution."""

    __tablename__ = "cleaning_rules"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    flow_id: Mapped[int] = mapped_column(
        ForeignKey("flows.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rule_type: Mapped[RuleType] = mapped_column(Enum(RuleType), nullable=False)
    column_name: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        comment="Target column; NULL means applies to all columns where relevant",
    )
    config: Mapped[dict] = mapped_column(JSON, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    flow: Mapped["Flow"] = relationship("Flow", back_populates="cleaning_rules")  # noqa: F821

    def __repr__(self) -> str:
        return (
            f"<CleaningRule id={self.id} type={self.rule_type} "
            f"order={self.order_index} flow_id={self.flow_id}>"
        )
