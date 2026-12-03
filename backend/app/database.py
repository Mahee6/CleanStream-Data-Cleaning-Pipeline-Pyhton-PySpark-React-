"""Async SQLAlchemy engine and session factory connected to the database in .env."""


from __future__ import annotations
from collections.abc import AsyncGenerator
from typing import Any
import asyncio
import logging
import ssl
import sys

# On Windows with Python 3.8+, use WindowsSelectorEventLoopPolicy to support SSL with aiomysql
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

logger = logging.getLogger("clearstream.database")


class Base(DeclarativeBase):
    """Shared declarative base for all ORM models."""
    type_annotation_map: dict[Any, Any] = {}


# Build connect_args with SSL support for Azure Database for MySQL
connect_args: dict[str, Any] = {}
if "azure.com" in settings.db_host.lower() or settings.db_port == 3306:
    ssl_ctx = ssl.create_default_context()
    ssl_ctx.check_hostname = False
    ssl_ctx.verify_mode = ssl.CERT_NONE
    connect_args["ssl"] = ssl_ctx

logger.info(
    f"Configuring primary database from .env: "
    f"{settings.db_user}@{settings.db_host}:{settings.db_port}/{settings.db_name}"
)

# Connect strictly to database_url from .env
engine = create_async_engine(
    settings.database_url,
    echo=(settings.app_env == "development"),
    pool_recycle=3600,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
    connect_args=connect_args,
)

AsyncSessionLocal: async_sessionmaker[AsyncSession] = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
    autocommit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding an active transactional session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


def ensure_database_exists() -> None:
    """Ensure the target MySQL schema exists before connecting via SQLAlchemy."""
    try:
        import pymysql
        conn = pymysql.connect(
            host=settings.db_host,
            port=settings.db_port,
            user=settings.db_user,
            password=settings.db_password,
            connect_timeout=5,
        )
        with conn.cursor() as cursor:
            cursor.execute(f"CREATE DATABASE IF NOT EXISTS `{settings.db_name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;")
        conn.commit()
        conn.close()
    except Exception as exc:
        logger.warning(f"Could not auto-create database '{settings.db_name}': {exc}")


async def create_all_tables() -> None:
    """Create all ORM tables directly in the configured database (idempotent)."""
    ensure_database_exists()
    import app.models  # noqa: F401
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)