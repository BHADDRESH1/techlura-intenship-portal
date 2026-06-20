import os
from typing import Optional, List
from pydantic_settings import BaseSettings
from pydantic import ConfigDict


class Settings(BaseSettings):
    model_config = ConfigDict(env_file=".env", extra="ignore")

    PROJECT_NAME: str = "TECHLURA Internship Management Portal"

    # Environment: "development" | "staging" | "production"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./techlura.db")

    # Security
    SECRET_KEY: str = os.getenv("SECRET_KEY", "insecure-default-change-in-production")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # CORS – comma-separated list of allowed origins
    # Example: https://techlura.vercel.app,https://www.techlura.com
    ALLOWED_ORIGINS: str = os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,"
        "https://techlura-intenship-portal.vercel.app,"
        "https://techlura-intenship-portal-git-master-bhaddresh1s-projects.vercel.app,"
        "https://techlura-intenship-portal-bhaddresh1s-projects.vercel.app"
    )

    # Logging
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "info")
    SQL_DEBUG: bool = os.getenv("SQL_DEBUG", "false").lower() == "true"

    # Supabase credentials (optional)
    SUPABASE_URL: Optional[str] = None
    SUPABASE_ANON_KEY: Optional[str] = None
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None

    # Legacy – kept for Alembic compatibility, unused at runtime
    DIRECT_URL: Optional[str] = None

    @property
    def allowed_origins_list(self) -> List[str]:
        """Parse ALLOWED_ORIGINS env string into a Python list."""
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"


settings = Settings()
