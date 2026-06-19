from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from models.certificate import Certificate
from schemas.certificate import CertificateCreate
from repositories.base import BaseRepository

class CertificateRepository(BaseRepository[Certificate, CertificateCreate, CertificateCreate]):
    async def get_by_code(self, db: AsyncSession, code: str) -> Optional[Certificate]:
        stmt = (
            select(Certificate)
            .options(selectinload(Certificate.user))
            .options(selectinload(Certificate.program))
            .where(Certificate.verification_code == code)
            .where(Certificate.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_by_number(self, db: AsyncSession, number: str) -> Optional[Certificate]:
        stmt = (
            select(Certificate)
            .options(selectinload(Certificate.user))
            .options(selectinload(Certificate.program))
            .where(Certificate.certificate_number == number)
            .where(Certificate.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

certificate_repo = CertificateRepository(Certificate)
