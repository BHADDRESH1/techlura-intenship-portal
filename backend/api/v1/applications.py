from fastapi import APIRouter, Depends, Query, BackgroundTasks, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, Any
from uuid import UUID

from api.deps import get_db, get_current_admin_or_hr
from services.application import ApplicationService
from services.document import DocumentService
from models.user import User
from schemas.common import APIResponse, PaginatedResponse
from schemas.application import ApplicationOut, ApplicationCreate, ApplicationStatusUpdate, DashboardStats

router = APIRouter()

@router.get("/stats", response_model=APIResponse[DashboardStats])
async def read_application_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Get metrics statistics for dashboard. Admin/HR only."""
    stats = await ApplicationService.calculate_stats(db)
    return {
        "success": True,
        "message": "Dashboard statistics calculated successfully",
        "data": stats
    }

@router.get("/", response_model=APIResponse[PaginatedResponse[ApplicationOut]])
async def read_applications(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    sort: str = Query("created_at"),
    order: str = Query("desc"),
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    program_id: Optional[UUID] = Query(None),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Get all applications. Supports pagination, sorting, search, status filter, and program filter. Admin/HR only."""
    items, total, p, pages, l = await ApplicationService.list_applications(
        db,
        page=page,
        limit=limit,
        sort=sort,
        order=order,
        search=search,
        status=status,
        program_id=program_id
    )
    return {
        "success": True,
        "message": "Applications retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": p,
            "pages": pages,
            "limit": l
        }
    }

@router.get("/{application_id}", response_model=APIResponse[ApplicationOut])
async def read_application(
    application_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Get application details. Admin/HR only."""
    application = await ApplicationService.get_application(db, application_id)
    return {
        "success": True,
        "message": "Application retrieved successfully",
        "data": application
    }

@router.post("/", response_model=APIResponse[ApplicationOut], status_code=status.HTTP_201_CREATED)
async def create_application(
    application_in: ApplicationCreate,
    db: AsyncSession = Depends(get_db)
) -> Any:
    """Submit a new internship application. Publicly accessible."""
    application = await ApplicationService.submit_application(db, app_in=application_in)
    return {
        "success": True,
        "message": "Application submitted successfully",
        "data": application
    }

@router.put("/{application_id}/status", response_model=APIResponse[ApplicationOut])
async def update_application_status(
    application_id: UUID,
    status_in: ApplicationStatusUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """
    Update application status. Admin/HR only.
    If status is moved to 'Selected', offer letter PDF will be queued for generation.
    """
    application = await ApplicationService.update_status(
        db,
        application_id=application_id,
        new_status=status_in.status,
        current_user_email=current_user.email
    )
    
    # If accepted, trigger background task to process PDF Offer Letter
    if status_in.status == "Selected" or status_in.status == "Offer Sent":
        # Simulate PDF generation and queue email
        # BackgroundTasks is used to prevent route blocks
        def process_offer_letter():
            print(f"Background: Generating offer letter PDF for {application.full_name} ({application.program.title})")
            DocumentService.generate_offer_letter_pdf(
                full_name=application.full_name,
                program_title=application.program.title,
                duration=application.preferred_duration or "3 Months"
            )
            # Log audit trail or write file
            
        background_tasks.add_task(process_offer_letter)

    return {
        "success": True,
        "message": f"Application status updated to {status_in.status}",
        "data": application
    }
