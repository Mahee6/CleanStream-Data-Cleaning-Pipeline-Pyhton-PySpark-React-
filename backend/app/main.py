"""FastAPI application entry point for ClearStream data cleaning pipeline APIs."""

from contextlib import asynccontextmanager
import asyncio
import logging
import sys

# Set SelectorEventLoop on Windows for aiomysql SSL support
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import create_all_tables
from app.routers import flows, sources, profiling, cleaning, load, connections

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("clearstream.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifecycle hook for startup initialization and clean shutdown."""
    logger.info("ClearStream backend initializing...")
    try:
        await create_all_tables()
        logger.info("Database schemas verified / created successfully.")
    except Exception as e:
        logger.warning(
            f"Database initialization deferred (verify Azure MySQL credentials in .env): {e}"
        )
    yield
    logger.info("ClearStream backend shutting down...")


app = FastAPI(
    title="ClearStream API",
    description="Enterprise PySpark Data Cleaning & Profiling Pipeline Platform",
    version="1.0.0",
    lifespan=lifespan,
)

# ── CORS Middleware ───────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── API Routers (/api/v1) ─────────────────────────────────────────────────────
API_V1_PREFIX = "/api/v1"

app.include_router(flows.router, prefix=API_V1_PREFIX)
app.include_router(sources.router, prefix=API_V1_PREFIX)
app.include_router(connections.router, prefix=API_V1_PREFIX)
app.include_router(profiling.router, prefix=API_V1_PREFIX)
app.include_router(cleaning.router, prefix=API_V1_PREFIX)
app.include_router(load.router, prefix=API_V1_PREFIX)


# ── Health Check ──────────────────────────────────────────────────────────────
@app.get("/health", tags=["System"])
async def health_check():
    """Health check endpoint for container orchestrators and monitoring."""
    return {
        "status": "ok",
        "service": "ClearStream API",
        "version": "1.0.0",
        "environment": settings.app_env,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host=settings.app_host,
        port=settings.app_port,
        reload=(settings.app_env == "development"),
    )