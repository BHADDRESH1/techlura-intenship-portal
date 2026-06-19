from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from typing import List, Optional

from api.deps import get_db, get_current_active_superuser
from models.application import Application
from models.program import Program
from models.user import User
from models.schemas import ApplicationOut, ApplicationCreate, ApplicationStatusUpdate, DashboardStats

router = APIRouter()

@router.get("/stats", response_model=DashboardStats)
async def read_application_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    """
    Get dashboard metrics. Admin/Super Admin only.
    """
    # Total applications count
    stmt_total = select(func.count(Application.id))
    res_total = await db.execute(stmt_total)
    total_apps = res_total.scalar() or 0

    # Under Review applications count
    stmt_review = select(func.count(Application.id)).where(Application.status == "Under Review")
    res_review = await db.execute(stmt_review)
    review_apps = res_review.scalar() or 0

    # Selected applications count
    stmt_selected = select(func.count(Application.id)).where(Application.status == "Selected")
    res_selected = await db.execute(stmt_selected)
    selected_apps = res_selected.scalar() or 0

    # Rejected applications count
    stmt_rejected = select(func.count(Application.id)).where(Application.status == "Rejected")
    res_rejected = await db.execute(stmt_rejected)
    rejected_apps = res_rejected.scalar() or 0

    # Active programs count
    stmt_programs = select(func.count(Program.id)).where(Program.status == "active")
    res_programs = await db.execute(stmt_programs)
    active_progs = res_programs.scalar() or 0

    return {
        "total_applications": total_apps,
        "under_review_applications": review_apps,
        "selected_applications": selected_apps,
        "rejected_applications": rejected_apps,
        "active_programs": active_progs
    }

@router.get("/", response_model=List[ApplicationOut])
async def read_applications(
    db: AsyncSession = Depends(get_db),
    status: Optional[str] = None,
    program_id: Optional[int] = None,
    current_user: User = Depends(get_current_active_superuser)
):
    """
    Get all applications. Admin/Super Admin only.
    """
    stmt = select(Application).options(selectinload(Application.program))
    
    if status:
        stmt = stmt.where(Application.status == status)
    if program_id:
        stmt = stmt.where(Application.program_id == program_id)
        
    stmt = stmt.order_by(Application.created_at.desc())
    res = await db.execute(stmt)
    return res.scalars().all()

@router.post("/", response_model=ApplicationOut, status_code=status.HTTP_201_CREATED)
async def create_application(
    application_in: ApplicationCreate,
    db: AsyncSession = Depends(get_db)
):
    """
    Submit a new internship application. Publicly accessible.
    """
    # Check if program exists and is active
    stmt = select(Program).where(Program.id == application_in.program_id)
    res = await db.execute(stmt)
    program = res.scalar_one_or_none()
    
    if not program:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Internship program not found"
        )
    if program.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This internship program is not active or accepting applications"
        )
        
    # Check if application with this email for the same program already exists
    stmt_dup = select(Application).where(
        Application.email == application_in.email,
        Application.program_id == application_in.program_id
    )
    res_dup = await db.execute(stmt_dup)
    if res_dup.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already applied for this program using this email address"
        )

    application = Application(**application_in.model_dump())
    db.add(application)
    await db.flush() # Populate ID
    
    # Reload with program relationship
    stmt_reload = select(Application).options(selectinload(Application.program)).where(Application.id == application.id)
    res_reload = await db.execute(stmt_reload)
    return res_reload.scalar_one()

@router.put("/{application_id}/status", response_model=ApplicationOut)
async def update_application_status(
    application_id: int,
    status_in: ApplicationStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    """
    Update application status. Admin/Super Admin only.
    """
    stmt = select(Application).options(selectinload(Application.program)).where(Application.id == application_id)
    res = await db.execute(stmt)
    application = res.scalar_one_or_none()
    if not application:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Application not found"
        )
        
    application.status = status_in.status
    db.add(application)
    return application
