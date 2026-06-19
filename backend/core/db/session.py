from sqlalchemy import pool
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from typing import AsyncGenerator
import os
from core.config import settings

is_testing = (
    os.getenv("TESTING") == "1"
    or "test" in str(settings.DATABASE_URL).lower()
)

engine = create_async_engine(
    str(settings.DATABASE_URL),
    echo=True,
    future=True,
    connect_args={
        "statement_cache_size": 0,
    },
    poolclass=pool.NullPool if is_testing else None,
)

SessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
