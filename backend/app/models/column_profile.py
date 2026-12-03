"""SQLAlchemy ORM model for ColumnProfile."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ColumnProfile(Base):
    """Column profiling statistics and schema type overrides."""

    __tablename__ = "column_profiles"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    source_id: Mapped[int] = mapped_column(
        ForeignKey("sources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    column_name: Mapped[str] = mapped_column(String(255), nullable=False)
    inferred_type: Mapped[str] = mapped_column(
        String(100), nullable=False, comment="Spark-inferred data type string"
    )
    user_type: Mapped[str | None] = mapped_column(
        String(100), nullable=True, comment="User-overridden target type"
    )
    date_format: Mapped[str | None] = mapped_column(
        String(100), nullable=True, comment="Spark/Java date format string"
    )
    null_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    null_percentage: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    distinct_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    min_value: Mapped[str | None] = mapped_column(String(500), nullable=True)
    max_value: Mapped[str | None] = mapped_column(String(500), nullable=True)
    mean_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    sample_values: Mapped[list | None] = mapped_column(
        JSON, nullable=True, comment="Up to 5 representative sample values"
    )
    is_selected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    source: Mapped["Source"] = relationship(  # noqa: F821
        "Source", back_populates="column_profiles"
    )

    def __repr__(self) -> str:
        return (
            f"<ColumnProfile id={self.id} column={self.column_name!r} "
            f"source_id={self.source_id}>"
        )
