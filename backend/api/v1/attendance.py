from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, Any
from datetime import date
from uuid import UUID

from api.deps import get_db, get_current_active_user, get_current_admin_or_hr, get_current_intern
from services.attendance import AttendanceService
from models.user import User
from schemas.common import APIResponse, PaginatedResponse
from schemas.attendance import AttendanceOut, CheckInRequest, CheckOutRequest

router = APIRouter()

@router.post("/check-in", response_model=APIResponse[AttendanceOut])
async def clock_in(
    check_in_in: CheckInRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Register daily check-in log for currently logged-in user."""
    attendance = await AttendanceService.clock_in(
        db,
        user_id=current_user.id,
        date_val=check_in_in.date,
        time_val=check_in_in.time
    )
    return {
        "success": True,
        "message": "Checked in successfully",
        "data": attendance
    }

@router.post("/check-out", response_model=APIResponse[AttendanceOut])
async def clock_out(
    check_out_in: CheckOutRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Register daily check-out log for currently logged-in user."""
    import datetime
    today = datetime.date.today()
    attendance = await AttendanceService.clock_out(
        db,
        user_id=current_user.id,
        date_val=today,
        time_val=check_out_in.time
    )
    return {
        "success": True,
        "message": "Checked out successfully",
        "data": attendance
    }

@router.get("/me", response_model=APIResponse[PaginatedResponse[AttendanceOut]])
async def read_my_attendance(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Get personal attendance logs for the logged-in user."""
    items, total, p, pages, l = await AttendanceService.list_user_attendance(
        db, user_id=current_user.id, page=page, limit=limit
    )
    return {
        "success": True,
        "message": "Attendance history retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": p,
            "pages": pages,
            "limit": l
        }
    }

@router.get("/", response_model=APIResponse[PaginatedResponse[AttendanceOut]])
async def read_all_attendance(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    selected_date: Optional[date] = Query(None),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Get all attendance logs. Supports pagination and date filter. Admin/HR only."""
    items, total, p, pages, l = await AttendanceService.list_all_attendance(
        db, page=page, limit=limit, selected_date=selected_date
    )
    return {
        "success": True,
        "message": "All attendance logs retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": p,
            "pages": pages,
            "limit": l
        }
    }
