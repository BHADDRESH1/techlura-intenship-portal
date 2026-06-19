from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models.setting import Setting
from schemas.setting import SettingCreate, SettingUpdate
from repositories.base import BaseRepository

class SettingRepository(BaseRepository[Setting, SettingCreate, SettingUpdate]):
    async def get_by_key(self, db: AsyncSession, key: str) -> Optional[Setting]:
        stmt = select(Setting).where(Setting.key == key).where(Setting.deleted_at.is_(None))
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

setting_repo = SettingRepository(Setting)
