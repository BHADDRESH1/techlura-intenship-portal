from sqlalchemy import pool
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from typing import AsyncGenerator
import os
from core.config import settings

# Create async engine for database connection
# Use NullPool during testing to prevent connection reuse across closed event loops
is_testing = os.getenv("TESTING") == "1" or "test" in settings.DATABASE_URL

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=True, # Log SQL queries in console for debugging (optional)
    future=True,
    poolclass=pool.NullPool if is_testing else None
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
