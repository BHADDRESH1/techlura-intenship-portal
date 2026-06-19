from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import date
from uuid import UUID

from models.attendance import Attendance
from schemas.attendance import AttendanceCreate, AttendanceUpdate
from repositories.base import BaseRepository

class AttendanceRepository(BaseRepository[Attendance, AttendanceCreate, AttendanceUpdate]):
    async def get_by_date_and_user(self, db: AsyncSession, date_val: date, user_id: UUID) -> Optional[Attendance]:
        stmt = (
            select(Attendance)
            .where(Attendance.date == date_val)
            .where(Attendance.user_id == user_id)
            .where(Attendance.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

attendance_repo = AttendanceRepository(Attendance)
