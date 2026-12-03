"""SQLAlchemy ORM model for Flow."""

from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import DateTime, Enum, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class FlowStatus(str, enum.Enum):
    draft = "draft"
    active = "active"
    paused = "paused"
    archived = "archived"
    DRAFT = "draft"
    ACTIVE = "active"
    PAUSED = "paused"
    ARCHIVED = "archived"


class Flow(Base):
    """End-to-end data cleaning pipeline flow entity."""

    __tablename__ = "flows"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[FlowStatus] = mapped_column(
        Enum(FlowStatus), nullable=False, default=FlowStatus.draft
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True, onupdate=func.now()
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    sources: Mapped[list["Source"]] = relationship(  # noqa: F821
        "Source", back_populates="flow", cascade="all, delete-orphan", lazy="select"
    )
    cleaning_rules: Mapped[list["CleaningRule"]] = relationship(  # noqa: F821
        "CleaningRule",
        back_populates="flow",
        cascade="all, delete-orphan",
        order_by="CleaningRule.order_index",
        lazy="select",
    )
    load_config: Mapped["LoadConfig | None"] = relationship(  # noqa: F821
        "LoadConfig", back_populates="flow", cascade="all, delete-orphan", uselist=False, lazy="select"
    )
    pipeline_runs: Mapped[list["PipelineRun"]] = relationship(  # noqa: F821
        "PipelineRun", back_populates="flow", cascade="all, delete-orphan", lazy="select"
    )

    def __repr__(self) -> str:
        return f"<Flow id={self.id} name={self.name!r} status={self.status}>"
