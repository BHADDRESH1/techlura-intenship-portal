from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from models.module_resource import ModuleResource
from schemas.module import ModuleResourceCreate, ModuleResourceUpdate
from repositories.base import BaseRepository
from typing import List, Tuple, Dict, Any, Optional
from uuid import UUID

class ModuleResourceRepository(BaseRepository[ModuleResource, ModuleResourceCreate, ModuleResourceUpdate]):
    async def get_resources_for_module(self, db: AsyncSession, module_id: UUID) -> List[ModuleResource]:
        """Fetch all resources for a specific module sorted by display_order"""
        stmt = select(ModuleResource).where(
            ModuleResource.module_id == module_id,
            ModuleResource.deleted_at.is_(None)
        ).order_by(asc(ModuleResource.display_order))
        res = await db.execute(stmt)
        return list(res.scalars().all())

module_resource_repo = ModuleResourceRepository(ModuleResource)
