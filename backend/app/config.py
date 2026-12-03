"""Application runtime configuration loaded from environment variables."""


from __future__ import annotations
from functools import lru_cache
import os
from pathlib import Path
from typing import List
from urllib.parse import quote_plus

# Locate .env in the backend folder and load into os.environ
BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_DIR / ".env"
if ENV_FILE.exists():
    try:
        from dotenv import load_dotenv
        load_dotenv(dotenv_path=ENV_FILE, override=True)
    except Exception:
        pass
    # Guaranteed fallback parser
    with open(ENV_FILE, encoding="utf-8") as _f:
        for _line in _f:
            _line = _line.strip()
            if _line and not _line.startswith("#") and "=" in _line:
                _k, _v = _line.split("=", 1)
                os.environ[_k.strip()] = _v.strip()

try:
    from pydantic_settings import BaseSettings, SettingsConfigDict
    from pydantic import Field, field_validator

    class Settings(BaseSettings):
        """Application-wide settings loaded from environment variables / .env file."""

        model_config = SettingsConfigDict(
            env_file=str(ENV_FILE) if ENV_FILE.exists() else ".env",
            env_file_encoding="utf-8",
            case_sensitive=False,
            extra="ignore",
        )

        db_host: str = Field("localhost", description="Azure MySQL hostname")
        db_port: int = Field(3306, description="MySQL port")
        db_user: str = Field("root", description="Database username")
        db_password: str = Field("", description="Database password")
        db_name: str = Field("clearstream", description="Database / schema name")

        azure_storage_connection_string: str = Field(
            default="", description="Azure Blob Storage connection string"
        )

        app_env: str = Field("development", description="Application environment")
        app_host: str = Field("0.0.0.0", description="Bind host")
        app_port: int = Field(8000, description="Bind port")
        cors_origins: str = Field(
            "http://localhost:5173",
            description="Comma-separated list of allowed CORS origins",
        )

        spark_master: str = Field("local[*]", description="Spark master URL")
        spark_app_name: str = Field("ClearStream", description="Spark application name")

        @property
        def database_url(self) -> str:
            """Async SQLAlchemy connection URL (aiomysql driver) with URL-encoded credentials."""
            encoded_password = quote_plus(self.db_password) if self.db_password else ""
            return (
                f"mysql+aiomysql://{self.db_user}:{encoded_password}"
                f"@{self.db_host}:{self.db_port}/{self.db_name}"
                "?charset=utf8mb4"
            )

        @property
        def cors_origins_list(self) -> List[str]:
            return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

except ImportError:
    # Fallback when pydantic-settings is not yet installed
    class Settings:
        def __init__(self):
            self.db_host = os.getenv("DB_HOST", "localhost")
            self.db_port = int(os.getenv("DB_PORT", "3306"))
            self.db_user = os.getenv("DB_USER", "root")
            self.db_password = os.getenv("DB_PASSWORD", "")
            self.db_name = os.getenv("DB_NAME", "clearstream")
            self.azure_storage_connection_string = os.getenv("AZURE_STORAGE_CONNECTION_STRING", "")
            self.app_env = os.getenv("APP_ENV", "development")
            self.app_host = os.getenv("APP_HOST", "0.0.0.0")
            self.app_port = int(os.getenv("APP_PORT", "8000"))
            self.cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:5173")
            self.spark_master = os.getenv("SPARK_MASTER", "local[*]")
            self.spark_app_name = os.getenv("SPARK_APP_NAME", "ClearStream")

        @property
        def database_url(self) -> str:
            encoded_password = quote_plus(self.db_password) if self.db_password else ""
            return (
                f"mysql+aiomysql://{self.db_user}:{encoded_password}"
                f"@{self.db_host}:{self.db_port}/{self.db_name}"
                "?charset=utf8mb4"
            )

        @property
        def cors_origins_list(self) -> List[str]:
            return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings: Settings = get_settings()