from fastapi import APIRouter, Depends, Query, status, File, UploadFile, Form
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, Any, List
from uuid import UUID

from api.deps import get_db, get_current_active_user, get_current_admin_or_hr
from services.intern_enrollment import InternEnrollmentService
from models.user import User
from schemas.common import APIResponse, PaginatedResponse
from schemas.intern_enrollment import (
    InternEnrollmentCreate, InternEnrollmentUpdate, InternEnrollmentOut,
    BulkEnrollmentRequest, CSVEnrollmentResponse
)

router = APIRouter()

@router.get("/", response_model=APIResponse[PaginatedResponse[InternEnrollmentOut]])
async def read_enrollments(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    batch_id: Optional[UUID] = Query(None),
    intern_id: Optional[UUID] = Query(None),
    mentor_id: Optional[UUID] = Query(None),
    enrollment_status: Optional[str] = Query(None),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Get list of intern enrollments. Filter by batch, intern, mentor, status. Scoped by user role."""
    filters = {}
    if batch_id:
        filters["batch_id"] = batch_id
    if intern_id:
        filters["intern_id"] = intern_id
    if mentor_id:
        filters["mentor_id"] = mentor_id
    if enrollment_status:
        filters["enrollment_status"] = enrollment_status

    items, total = await InternEnrollmentService.list_enrollments(
        db, page=page, limit=limit, filters=filters, current_user=current_user
    )
    
    total_pages = (total + limit - 1) // limit if total > 0 else 1

    # Enrich response with dynamic batch/program/user details
    for item in items:
        if item.batch:
            item.batch_name = item.batch.batch_name
            item.batch_code = item.batch.batch_code
            if item.batch.program:
                item.program_title = item.batch.program.title
                item.program_id = item.batch.program.id

    return {
        "success": True,
        "message": "Enrollments retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": page,
            "pages": total_pages,
            "limit": limit
        }
    }

@router.get("/{id}", response_model=APIResponse[InternEnrollmentOut])
async def read_enrollment(
    id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Get details of an enrollment by UUID."""
    enrollment = await InternEnrollmentService.get_enrollment(db, id, current_user=current_user)
    if enrollment.batch:
        enrollment.batch_name = enrollment.batch.batch_name
        enrollment.batch_code = enrollment.batch.batch_code
        if enrollment.batch.program:
            enrollment.program_title = enrollment.batch.program.title
            enrollment.program_id = enrollment.batch.program.id
    return {
        "success": True,
        "message": "Enrollment details retrieved successfully",
        "data": enrollment
    }

@router.post("/", response_model=APIResponse[InternEnrollmentOut], status_code=status.HTTP_201_CREATED)
async def enroll_intern(
    enroll_in: InternEnrollmentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Enroll an existing intern into a batch manually. Admin/HR only."""
    enrollment = await InternEnrollmentService.enroll_intern_single(
        db,
        batch_id=enroll_in.batch_id,
        intern_id=enroll_in.intern_id,
        current_user=current_user,
        override_capacity=enroll_in.override_capacity
    )
    if enrollment.batch:
        enrollment.batch_name = enrollment.batch.batch_name
        enrollment.batch_code = enrollment.batch.batch_code
        if enrollment.batch.program:
            enrollment.program_title = enrollment.batch.program.title
            enrollment.program_id = enrollment.batch.program.id
    return {
        "success": True,
        "message": "Intern enrolled successfully",
        "data": enrollment
    }

@router.post("/bulk", response_model=APIResponse[List[InternEnrollmentOut]])
async def enroll_interns_bulk(
    bulk_in: BulkEnrollmentRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Bulk enroll multiple existing interns. Admin/HR only."""
    enrollments = await InternEnrollmentService.enroll_interns_bulk(
        db,
        batch_id=bulk_in.batch_id,
        intern_ids=bulk_in.intern_ids,
        current_user=current_user
    )
    # Map program titles
    for e in enrollments:
        if e.batch:
            e.batch_name = e.batch.batch_name
            e.batch_code = e.batch.batch_code
            if e.batch.program:
                e.program_title = e.batch.program.title
                e.program_id = e.batch.program.id
    return {
        "success": True,
        "message": f"Successfully enrolled {len(enrollments)} interns",
        "data": enrollments
    }

@router.post("/csv", response_model=APIResponse[CSVEnrollmentResponse])
async def enroll_interns_csv(
    batch_id: UUID = Form(...),
    mode: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Bulk import and enroll interns via CSV. Supports existing users and auto-creating new users. Admin/HR only."""
    # Enforce maximum 2MB size limit for CSV file uploads
    content = await file.read()
    if len(content) > 2 * 1024 * 1024:
        from fastapi import HTTPException
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV file size exceeds the maximum allowed limit of 2MB."
        )
        
    res = await InternEnrollmentService.import_via_csv(
        db,
        batch_id=batch_id,
        file_content=content,
        mode=mode,
        current_user=current_user
    )
    return {
        "success": True,
        "message": "CSV import processed",
        "data": res
    }

@router.put("/{id}", response_model=APIResponse[InternEnrollmentOut])
async def update_enrollment(
    id: UUID,
    update_in: InternEnrollmentUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Update enrollment properties (e.g., status, transfer batch). Scoped access control."""
    if update_in.batch_id:
        enrollment = await InternEnrollmentService.transfer_intern(
            db,
            enrollment_id=id,
            new_batch_id=update_in.batch_id,
            current_user=current_user
        )
    else:
        enrollment = await InternEnrollmentService.update_enrollment(
            db,
            id=id,
            update_in=update_in,
            current_user=current_user
        )
        
    if enrollment.batch:
        enrollment.batch_name = enrollment.batch.batch_name
        enrollment.batch_code = enrollment.batch.batch_code
        if enrollment.batch.program:
            enrollment.program_title = enrollment.batch.program.title
            enrollment.program_id = enrollment.batch.program.id
            
    return {
        "success": True,
        "message": "Enrollment updated successfully",
        "data": enrollment
    }

@router.delete("/{id}", response_model=APIResponse[InternEnrollmentOut])
async def delete_enrollment(
    id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Delete (soft-delete) an enrollment. Admin/HR only."""
    enrollment = await InternEnrollmentService.remove_enrollment(db, id=id, current_user=current_user)
    return {
        "success": True,
        "message": "Enrollment removed successfully",
        "data": enrollment
    }
