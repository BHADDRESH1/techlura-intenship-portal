from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, Any, Dict
from uuid import UUID
from pydantic import BaseModel, Field

from api.deps import get_db, get_current_admin_or_hr, get_current_user_optional
from services.program import ProgramService
from models.user import User
from schemas.common import APIResponse, PaginatedResponse
from schemas.program import ProgramOut, ProgramCreate, ProgramUpdate

router = APIRouter()

class StatusUpdateSchema(BaseModel):
    status: str = Field(..., description="Program status")

@router.get("/", response_model=APIResponse[PaginatedResponse[ProgramOut]])
async def read_programs(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    sort: str = Query("created_at"),
    order: str = Query("desc"),
    search: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    current_user: Optional[User] = Depends(get_current_user_optional)
) -> Any:
    """Get all programs. Supports pagination, sorting, search, category filter, and status filter."""
    # Check permissions: only admin, super_admin, hr can view Draft, Archived etc.
    is_privileged = False
    if current_user:
        role_name = current_user.role.name if current_user.role else None
        if current_user.is_superuser or role_name in ["admin", "super_admin", "hr"]:
            is_privileged = True
            
    allowed_statuses = None
    if not is_privileged:
        allowed_statuses = ["Published", "Applications Open"]
        
    items, total, p, pages, l = await ProgramService.list_programs(
        db,
        page=page,
        limit=limit,
        sort=sort,
        order=order,
        search=search,
        category=category,
        status=status,
        allowed_statuses=allowed_statuses
    )
    return {
        "success": True,
        "message": "Programs retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": p,
            "pages": pages,
            "limit": l
        }
    }

@router.get("/stats", response_model=APIResponse[Dict[str, Any]])
async def read_global_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Get global program statistics (Total, Active, Inactive, Charts data). Admin/HR only."""
    stats = await ProgramService.get_global_stats(db)
    return {
        "success": True,
        "message": "Global program statistics retrieved successfully",
        "data": stats
    }

@router.get("/by-slug/{slug}", response_model=APIResponse[ProgramOut])
async def read_program_by_slug(
    slug: str,
    db: AsyncSession = Depends(get_db)
) -> Any:
    """Get program track by SEO slug (public endpoint)"""
    program = await ProgramService.get_program_by_slug(db, slug)
    return {
        "success": True,
        "message": "Program retrieved successfully by slug",
        "data": program
    }

@router.get("/{program_id}/stats", response_model=APIResponse[Dict[str, Any]])
async def read_program_stats(
    program_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Get statistics and status breakdown for a specific program. Admin/HR only."""
    stats = await ProgramService.get_program_stats(db, program_id)
    return {
        "success": True,
        "message": "Program statistics retrieved successfully",
        "data": stats
    }

@router.get("/{program_id}", response_model=APIResponse[ProgramOut])
async def read_program(
    program_id: UUID,
    db: AsyncSession = Depends(get_db)
) -> Any:
    """Get program track by UUID"""
    program = await ProgramService.get_program(db, program_id)
    return {
        "success": True,
        "message": "Program retrieved successfully",
        "data": program
    }

@router.post("/", response_model=APIResponse[ProgramOut])
async def create_program(
    program_in: ProgramCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Create a new program. Admin/HR only."""
    program = await ProgramService.create_program(
        db, program_in=program_in, current_user=current_user
    )
    return {
        "success": True,
        "message": "Program track created successfully",
        "data": program
    }

@router.put("/{program_id}", response_model=APIResponse[ProgramOut])
async def update_program(
    program_id: UUID,
    program_in: ProgramUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Update a program. Admin/HR only."""
    program = await ProgramService.update_program(
        db, program_id=program_id, program_in=program_in, current_user=current_user
    )
    return {
        "success": True,
        "message": "Program track updated successfully",
        "data": program
    }

@router.patch("/{program_id}/status", response_model=APIResponse[ProgramOut])
async def update_program_status(
    program_id: UUID,
    status_in: StatusUpdateSchema,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Update program status workflow. Admin/HR only."""
    program_update = ProgramUpdate(status=status_in.status)
    program = await ProgramService.update_program(
        db, program_id=program_id, program_in=program_update, current_user=current_user
    )
    return {
        "success": True,
        "message": "Program status updated successfully",
        "data": program
    }

@router.post("/{program_id}/duplicate", response_model=APIResponse[ProgramOut])
async def duplicate_program(
    program_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Duplicate program track. Admin/HR only."""
    program = await ProgramService.duplicate_program(
        db, program_id=program_id, current_user=current_user
    )
    return {
        "success": True,
        "message": "Program duplicated successfully",
        "data": program
    }

@router.delete("/{program_id}", response_model=APIResponse[ProgramOut])
async def delete_program(
    program_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Soft-delete a program. Admin/HR only."""
    program = await ProgramService.delete_program(
        db, program_id=program_id, current_user=current_user
    )
    return {
        "success": True,
        "message": "Program track soft-deleted successfully",
        "data": program
    }

@router.post("/{program_id}/restore", response_model=APIResponse[ProgramOut])
async def restore_program(
    program_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Restore a soft-deleted program. Admin/HR only."""
    program = await ProgramService.restore_program(
        db, program_id=program_id, current_user=current_user
    )
    return {
        "success": True,
        "message": "Program track restored successfully",
        "data": program
    }

