from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Tuple, Optional
from datetime import date, time, datetime
from uuid import UUID

from repositories.attendance import attendance_repo
from models.attendance import Attendance
from core.exceptions import NotFoundException, TechluraException

class AttendanceService:
    @staticmethod
    async def clock_in(db: AsyncSession, *, user_id: UUID, date_val: date, time_val: time) -> Attendance:
        """Register check-in log for today. Enforce single clock-in rule."""
        existing = await attendance_repo.get_by_date_and_user(db, date_val, user_id)
        if existing:
            raise TechluraException("You have already checked in for today")
            
        # Determine status (e.g. late check-in if past 09:30 AM)
        status_val = "Present"
        late_boundary = time(9, 30, 0)
        if time_val > late_boundary:
            status_val = "Late"
            
        attendance = Attendance(
            date=date_val,
            check_in=time_val,
            status=status_val,
            user_id=user_id
        )
        db.add(attendance)
        await db.flush()
        return attendance

    @staticmethod
    async def clock_out(db: AsyncSession, *, user_id: UUID, date_val: date, time_val: time) -> Attendance:
        """Register check-out log for today."""
        attendance = await attendance_repo.get_by_date_and_user(db, date_val, user_id)
        if not attendance:
            raise NotFoundException("Check-in record not found for today. Please clock in first.")
            
        if attendance.check_out is not None:
            raise TechluraException("You have already clocked out for today")
            
        attendance.check_out = time_val
        db.add(attendance)
        await db.flush()
        return attendance

    @staticmethod
    async def list_user_attendance(
        db: AsyncSession, *, user_id: UUID, page: int = 1, limit: int = 20
    ) -> Tuple[List[Attendance], int, int, int, int]:
        """Fetch attendance log list for an intern"""
        filters = {"user_id": user_id}
        return await attendance_repo.get_multi(
            db,
            page=page,
            limit=limit,
            sort="date",
            order="desc",
            filters=filters
        )

    @staticmethod
    async def list_all_attendance(
        db: AsyncSession, *, page: int = 1, limit: int = 20, selected_date: Optional[date] = None
    ) -> Tuple[List[Attendance], int, int, int, int]:
        """Fetch all logs for admin evaluation"""
        filters = {}
        if selected_date:
            filters["date"] = selected_date
            
        return await attendance_repo.get_multi(
            db,
            page=page,
            limit=limit,
            sort="date",
            order="desc",
            filters=filters
        )
