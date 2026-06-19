from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, Any, List
from uuid import UUID

from api.deps import get_db, get_current_active_user, get_current_admin_or_hr
from services.internship_batch import InternshipBatchService
from models.user import User
from schemas.common import APIResponse, PaginatedResponse
from schemas.internship_batch import (
    InternshipBatchCreate, InternshipBatchUpdate, InternshipBatchOut, BatchDashboardStats
)

router = APIRouter()

@router.get("/stats", response_model=APIResponse[BatchDashboardStats])
async def get_batch_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Get dashboard stats aggregates for batches and enrollments. Admin/HR only."""
    stats = await InternshipBatchService.get_dashboard_stats(db)
    return {
        "success": True,
        "message": "Batch stats retrieved successfully",
        "data": stats
    }

@router.get("/", response_model=APIResponse[PaginatedResponse[InternshipBatchOut]])
async def read_batches(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    program_id: Optional[UUID] = Query(None),
    batch_status: Optional[str] = Query(None),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Get list of internship batches. Page/limit pagination and program filter supported. Scoped by user role."""
    filters = {}
    if program_id:
        filters["program_id"] = program_id
    if batch_status:
        filters["batch_status"] = batch_status

    items, total = await InternshipBatchService.list_batches(
        db, page=page, limit=limit, filters=filters, current_user=current_user
    )
    
    total_pages = (total + limit - 1) // limit if total > 0 else 1
    
    # Expose program fields dynamically for output validation
    for batch in items:
        if batch.program:
            batch.program_title = batch.program.title
            batch.program_code = batch.program.code

    return {
        "success": True,
        "message": "Batches retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": page,
            "pages": total_pages,
            "limit": limit
        }
    }

@router.get("/{id}", response_model=APIResponse[InternshipBatchOut])
async def read_batch(
    id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Get detailed information of a batch by UUID."""
    batch = await InternshipBatchService.get_batch(db, id, current_user=current_user)
    if batch.program:
        batch.program_title = batch.program.title
        batch.program_code = batch.program.code
    return {
        "success": True,
        "message": "Batch details retrieved successfully",
        "data": batch
    }

@router.post("/", response_model=APIResponse[InternshipBatchOut], status_code=status.HTTP_201_CREATED)
async def create_batch(
    batch_in: InternshipBatchCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Create a new batch. Admin/HR only."""
    batch = await InternshipBatchService.create_batch(db, batch_in=batch_in, current_user=current_user)
    if batch.program:
        batch.program_title = batch.program.title
        batch.program_code = batch.program.code
    return {
        "success": True,
        "message": "Batch created successfully",
        "data": batch
    }

@router.put("/{id}", response_model=APIResponse[InternshipBatchOut])
async def update_batch(
    id: UUID,
    batch_in: InternshipBatchUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Update details of a batch. Admin/HR only."""
    batch = await InternshipBatchService.update_batch(db, batch_id=id, batch_in=batch_in, current_user=current_user)
    if batch.program:
        batch.program_title = batch.program.title
        batch.program_code = batch.program.code
    return {
        "success": True,
        "message": "Batch updated successfully",
        "data": batch
    }

@router.delete("/{id}", response_model=APIResponse[InternshipBatchOut])
async def delete_batch(
    id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Delete (soft-delete) a batch. Admin/HR only."""
    batch = await InternshipBatchService.delete_batch(db, batch_id=id, current_user=current_user)
    return {
        "success": True,
        "message": "Batch soft-deleted successfully",
        "data": batch
    }
