import logging
import os
from sqlalchemy import pool
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from typing import AsyncGenerator
from core.config import settings

logger = logging.getLogger(__name__)

# Determine if we're in testing mode
is_testing = os.getenv("TESTING") == "1" or "sqlite" in settings.DATABASE_URL.lower()

# Detect asyncpg usage (Supabase PostgreSQL)
_is_asyncpg = "asyncpg" in settings.DATABASE_URL

# Build engine kwargs
_engine_kwargs = {
    "echo": settings.SQL_DEBUG,   # Controlled via SQL_DEBUG env var – never True in production
    "future": True,
}

if is_testing:
    # NullPool prevents connection reuse across closed event loops during tests
    _engine_kwargs["poolclass"] = pool.NullPool
elif _is_asyncpg:
    # For Supabase Session Pooler (PgBouncer in session mode) + asyncpg:
    # - Disable prepared statement cache (statement_cache_size=0) to avoid
    #   "prepared statement already exists" errors from PgBouncer
    # - Use a moderate pool size appropriate for Supabase free tier
    _engine_kwargs["connect_args"] = {
        "statement_cache_size": 0,
        "server_settings": {
            "application_name": "techlura_api",
        },
    }
    _engine_kwargs["pool_size"] = 5
    _engine_kwargs["max_overflow"] = 10
    _engine_kwargs["pool_pre_ping"] = True
    _engine_kwargs["pool_recycle"] = 300  # Recycle connections every 5 minutes

engine = create_async_engine(
    settings.DATABASE_URL,
    **_engine_kwargs,
)

# Async session maker config
SessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI dependency that yields a database session and closes it afterwards.
    Commits on success, rolls back on any exception.
    """
    async with SessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
