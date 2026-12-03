"""SQLAlchemy ORM model for LoadConfig."""

from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, JSON, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class TargetType(str, enum.Enum):
    mysql = "mysql"
    postgresql = "postgresql"
    azure_mysql = "azure_mysql"
    azure_blob = "azure_blob"
    csv_download = "csv_download"


class WriteMode(str, enum.Enum):
    overwrite = "overwrite"
    append = "append"


class LoadConfig(Base):
    """Destination target and write configuration for pipeline output loading."""

    __tablename__ = "load_configs"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    flow_id: Mapped[int] = mapped_column(
        ForeignKey("flows.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    target_type: Mapped[TargetType] = mapped_column(Enum(TargetType), nullable=False)
    connection_config: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    target_table: Mapped[str | None] = mapped_column(String(255), nullable=True)
    write_mode: Mapped[WriteMode] = mapped_column(
        Enum(WriteMode), nullable=False, default=WriteMode.overwrite
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    flow: Mapped["Flow"] = relationship("Flow", back_populates="load_config")  # noqa: F821

    def __repr__(self) -> str:
        return (
            f"<LoadConfig id={self.id} target={self.target_type} "
            f"flow_id={self.flow_id}>"
        )
