"""SQLAlchemy ORM model for Source."""

from __future__ import annotations

import enum
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, JSON, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class SourceType(str, enum.Enum):
    mysql = "mysql"
    postgresql = "postgresql"
    azure_mysql = "azure_mysql"
    azure_blob = "azure_blob"


class FileFormat(str, enum.Enum):
    csv = "csv"
    parquet = "parquet"
    json = "json"


class Source(Base):
    """Data source connection configuration for raw ingestion."""

    __tablename__ = "sources"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    flow_id: Mapped[int] = mapped_column(
        ForeignKey("flows.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_type: Mapped[SourceType] = mapped_column(Enum(SourceType), nullable=False)
    connection_config: Mapped[dict] = mapped_column(
        JSON,
        nullable=False,
        comment="Encrypted-at-rest connection parameters (host/port/db/user/password or connection_string/container)",
    )
    table_name: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        comment="For DB sources: table name; for blob: file path",
    )
    file_format: Mapped[FileFormat | None] = mapped_column(
        Enum(FileFormat), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    flow: Mapped["Flow"] = relationship("Flow", back_populates="sources")  # noqa: F821
    column_profiles: Mapped[list["ColumnProfile"]] = relationship(  # noqa: F821
        "ColumnProfile",
        back_populates="source",
        cascade="all, delete-orphan",
        lazy="select",
    )

    def __repr__(self) -> str:
        return f"<Source id={self.id} type={self.source_type} flow_id={self.flow_id}>"
