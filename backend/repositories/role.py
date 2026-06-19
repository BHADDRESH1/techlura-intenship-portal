from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models.role import Role
from schemas.role import RoleCreate, RoleUpdate
from repositories.base import BaseRepository

class RoleRepository(BaseRepository[Role, RoleCreate, RoleUpdate]):
    async def get_by_name(self, db: AsyncSession, name: str) -> Optional[Role]:
        stmt = select(Role).where(Role.name == name).where(Role.deleted_at.is_(None))
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

role_repo = RoleRepository(Role)
