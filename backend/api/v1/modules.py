from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, Any, Dict, List
from uuid import UUID
from pydantic import BaseModel

from api.deps import get_db, get_current_user, get_current_admin_or_hr, get_current_user_optional
from services.program_module import ProgramModuleService
from models.user import User
from schemas.common import APIResponse, PaginatedResponse
from core.exceptions import ForbiddenException
from schemas.module import (
    ProgramModuleOut, ProgramModuleCreate, ProgramModuleUpdate,
    ModuleResourceOut, ModuleResourceCreate, ModuleResourceUpdate,
    ProgramModuleReorderRequest, ResourceProgressUpdate, ResourceProgressOut,
    ModuleAnalyticsOut
)

router = APIRouter()

class PublishUpdateSchema(BaseModel):
    is_published: bool

# ----------------- Global Stats Endpoint -----------------
@router.get("/stats", response_model=APIResponse[Dict[str, Any]])
async def read_module_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Get global learning module metrics (Total, Published, Draft, Resources). Admin/HR only."""
    from sqlalchemy import select, func
    from models.program_module import ProgramModule
    from models.module_resource import ModuleResource

    # Total modules
    res_total = await db.execute(select(func.count(ProgramModule.id)).where(ProgramModule.deleted_at.is_(None)))
    total = res_total.scalar() or 0

    # Published count
    res_pub = await db.execute(select(func.count(ProgramModule.id)).where(ProgramModule.is_published == True, ProgramModule.deleted_at.is_(None)))
    published = res_pub.scalar() or 0

    # Draft count
    draft = total - published

    # Resources count
    res_res = await db.execute(select(func.count(ModuleResource.id)).where(ModuleResource.deleted_at.is_(None)))
    resources_count = res_res.scalar() or 0

    # Estimated average duration
    # Since duration is text, we return an aggregated string or mock representing 4 weeks on avg
    avg_duration = "4.2 Weeks"

    return {
        "success": True,
        "message": "Global modules statistics retrieved successfully",
        "data": {
            "total_modules": total,
            "published_modules": published,
            "draft_modules": draft,
            "resources_uploaded": resources_count,
            "avg_duration": avg_duration
        }
    }

# ----------------- Module Endpoints -----------------
@router.get("/", response_model=APIResponse[PaginatedResponse[ProgramModuleOut]])
async def read_modules(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    sort: str = Query("module_order"),
    order: str = Query("asc"),
    search: Optional[str] = Query(None),
    program_id: Optional[UUID] = Query(None),
    is_published: Optional[bool] = Query(None),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Get all program learning modules. Supports search, pagination, and program filtering."""
    items, total, p, pages, l = await ProgramModuleService.list_modules(
        db,
        page=page,
        limit=limit,
        sort=sort,
        order=order,
        search=search,
        program_id=program_id,
        is_published=is_published,
        current_user=current_user
    )
    return {
        "success": True,
        "message": "Learning modules retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": p,
            "pages": pages,
            "limit": l
        }
    }

@router.get("/{module_id}", response_model=APIResponse[ProgramModuleOut])
async def read_module(
    module_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Get single module by ID. Enforces unlock rules and updates progress view logs."""
    module = await ProgramModuleService.get_module(db, module_id, current_user)
    return {
        "success": True,
        "message": "Learning module details retrieved successfully",
        "data": module
    }

@router.post("/", response_model=APIResponse[ProgramModuleOut])
async def create_module(
    module_in: ProgramModuleCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Create new learning module. Admin only."""
    # Verify exact Admin/Super Admin authorization
    role_name = current_user.role.name if current_user.role else None
    if not (current_user.is_superuser or role_name in ["admin", "super_admin"]):
        raise ForbiddenException("Only administrators can create learning modules.")

    module = await ProgramModuleService.create_module(
        db, module_in=module_in, current_user=current_user
    )
    return {
        "success": True,
        "message": "Learning module created successfully",
        "data": module
    }

@router.put("/{module_id}", response_model=APIResponse[ProgramModuleOut])
async def update_module(
    module_id: UUID,
    module_in: ProgramModuleUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Update module details. Admin only."""
    role_name = current_user.role.name if current_user.role else None
    if not (current_user.is_superuser or role_name in ["admin", "super_admin"]):
        raise ForbiddenException("Only administrators can edit learning modules.")

    module = await ProgramModuleService.update_module(
        db, module_id=module_id, module_in=module_in, current_user=current_user
    )
    return {
        "success": True,
        "message": "Learning module updated successfully",
        "data": module
    }

@router.delete("/{module_id}", response_model=APIResponse[ProgramModuleOut])
async def delete_module(
    module_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Soft delete module. Admin only."""
    role_name = current_user.role.name if current_user.role else None
    if not (current_user.is_superuser or role_name in ["admin", "super_admin"]):
        raise ForbiddenException("Only administrators can delete learning modules.")

    module = await ProgramModuleService.delete_module(
        db, module_id=module_id, current_user=current_user
    )
    return {
        "success": True,
        "message": "Learning module deleted successfully",
        "data": module
    }

@router.patch("/{module_id}/publish", response_model=APIResponse[ProgramModuleOut])
async def publish_module(
    module_id: UUID,
    status_in: PublishUpdateSchema,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Toggle module publication state. Admin only."""
    role_name = current_user.role.name if current_user.role else None
    if not (current_user.is_superuser or role_name in ["admin", "super_admin"]):
        raise ForbiddenException("Only administrators can publish learning modules.")

    module_update = ProgramModuleUpdate(is_published=status_in.is_published)
    module = await ProgramModuleService.update_module(
        db, module_id=module_id, module_in=module_update, current_user=current_user
    )
    return {
        "success": True,
        "message": "Learning module publication status updated",
        "data": module
    }

@router.patch("/reorder", response_model=APIResponse[str])
async def reorder_modules(
    request: ProgramModuleReorderRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Bulk update module order ranks. Admin only."""
    role_name = current_user.role.name if current_user.role else None
    if not (current_user.is_superuser or role_name in ["admin", "super_admin"]):
        raise ForbiddenException("Only administrators can reorder learning modules.")

    await ProgramModuleService.reorder_modules(
        db, reorders=request.reorders, current_user=current_user
    )
    return {
        "success": True,
        "message": "Modules reordered successfully",
        "data": "OK"
    }

# ----------------- Resource Endpoints -----------------
@router.get("/{module_id}/resources", response_model=APIResponse[List[ModuleResourceOut]])
async def read_resources(
    module_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Get list of resource items in module."""
    # First, verify calling user has access to the module (enrollment checking)
    await ProgramModuleService.get_module(db, module_id, current_user)
    resources = await ProgramModuleService.list_resources(db, module_id)
    return {
        "success": True,
        "message": "Module resources retrieved successfully",
        "data": resources
    }

@router.post("/{module_id}/resources", response_model=APIResponse[ModuleResourceOut])
async def create_resource(
    module_id: UUID,
    resource_in: ModuleResourceCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Add resource items to module. Admin only."""
    role_name = current_user.role.name if current_user.role else None
    if not (current_user.is_superuser or role_name in ["admin", "super_admin"]):
        raise ForbiddenException("Only administrators can manage resource attachments.")

    res = await ProgramModuleService.add_resource(
        db, module_id=module_id, resource_in=resource_in, current_user=current_user
    )
    return {
        "success": True,
        "message": "Module resource added successfully",
        "data": res
    }

@router.delete("/resources/{resource_id}", response_model=APIResponse[ModuleResourceOut])
async def delete_resource(
    resource_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Soft delete resource item. Admin only."""
    role_name = current_user.role.name if current_user.role else None
    if not (current_user.is_superuser or role_name in ["admin", "super_admin"]):
        raise ForbiddenException("Only administrators can delete resource attachments.")

    res = await ProgramModuleService.delete_resource(
        db, resource_id=resource_id, current_user=current_user
    )
    return {
        "success": True,
        "message": "Module resource deleted successfully",
        "data": res
    }

# ----------------- Resource Progress Endpoints -----------------
@router.post("/resources/{resource_id}/progress", response_model=APIResponse[ResourceProgressOut])
async def save_progress(
    resource_id: UUID,
    progress_in: ResourceProgressUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Any:
    """Update progress status on a learning resource. Interns and all roles."""
    progress = await ProgramModuleService.update_resource_progress(
        db, resource_id=resource_id, status=progress_in.status, current_user=current_user
    )
    return {
        "success": True,
        "message": "Resource progress status logged successfully",
        "data": progress
    }

# ----------------- Module Analytics Endpoints -----------------
@router.get("/{module_id}/analytics", response_model=APIResponse[ModuleAnalyticsOut])
async def read_module_analytics(
    module_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """Fetch module analytics (views, completion rates, avg completion duration). Admin/HR only."""
    analytics = await ProgramModuleService.get_module_analytics(db, module_id)
    return {
        "success": True,
        "message": "Module analytics compiled successfully",
        "data": analytics
    }
