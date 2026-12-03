"""SQLAlchemy ORM model for SavedConnection."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Enum, JSON, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.source import SourceType


class SavedConnection(Base):
    """Reusable named database or storage connection credentials."""

    __tablename__ = "saved_connections"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(
        String(150), nullable=False, unique=True,
        comment="Human-friendly label (e.g. 'Prod Azure MySQL')",
    )
    description: Mapped[str | None] = mapped_column(
        String(500), nullable=True,
        comment="Optional notes about this connection",
    )
    source_type: Mapped[SourceType] = mapped_column(
        Enum(SourceType), nullable=False,
    )
    connection_config: Mapped[dict] = mapped_column(
        JSON, nullable=False,
        comment="Connection parameters (host/port/db/user/password or connection_string/container)",
    )
    last_tested_at: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True,
        comment="Timestamp of last successful test-connection",
    )
    last_test_success: Mapped[bool | None] = mapped_column(
        nullable=True, default=None,
        comment="Result of last connectivity test",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(),
    )
    updated_at: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True, onupdate=func.now(),
    )

    def __repr__(self) -> str:
        return f"<SavedConnection id={self.id} name={self.name!r} type={self.source_type}>"
