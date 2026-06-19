from fastapi import APIRouter, Depends, Query, status, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional, Any, Dict, List
from uuid import UUID

from api.deps import get_db, get_current_active_user, get_current_admin_or_hr
from services.user import UserService
from models.user import User
from models.role import Role
from schemas.common import APIResponse, PaginatedResponse
from schemas.user import UserOut, UserCreate, UserUpdate, UserImport, SupabaseUserOut
from schemas.role import RoleOut

router = APIRouter()

async def get_current_super_admin(
    current_user: User = Depends(get_current_active_user)
) -> User:
    role_name = current_user.role.name if current_user.role else None
    if not current_user.is_superuser and role_name != "super_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin has access to this module"
        )
    return current_user

# 1. Get current logged in user (Publicly available to all logged in users)
@router.get("/me", response_model=APIResponse[UserOut])
async def read_users_me(
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """
    Get current user profile. Returns wrapped APIResponse.
    """
    return {
        "success": True,
        "message": "User profile retrieved successfully",
        "data": current_user
    }

# 2. Get user statistics breakdown (Only Super Admin)
@router.get("/stats", response_model=APIResponse[Dict[str, Any]])
async def read_user_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_super_admin)
) -> Any:
    """Get breakdown of total users, active/inactive states, and role statistics"""
    stats = await UserService.get_user_stats(db)
    return {
        "success": True,
        "message": "User statistics compiled successfully",
        "data": stats
    }

# 3. List users with search, sort, filters (Only Super Admin)
@router.get("/", response_model=APIResponse[PaginatedResponse[UserOut]])
async def list_users(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    sort: str = Query("created_at"),
    order: str = Query("desc"),
    search: Optional[str] = Query(None),
    role_id: Optional[UUID] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """List users directory. Supports searching, sorting, role filters, and status filters."""
    items, total, p, pages, l = await UserService.list_users(
        db,
        page=page,
        limit=limit,
        sort=sort,
        order=order,
        search=search,
        role_id=role_id,
        status=status
    )
    return {
        "success": True,
        "message": "Users directory retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": p,
            "pages": pages,
            "limit": l
        }
    }

# 3.5. List all roles (Only Super Admin / Admin / HR)
@router.get("/roles", response_model=APIResponse[List[RoleOut]])
async def list_roles(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_admin_or_hr)
) -> Any:
    """List all available user roles"""
    stmt = select(Role)
    res = await db.execute(stmt)
    roles = res.scalars().all()
    return {
        "success": True,
        "message": "Roles retrieved successfully",
        "data": roles
    }

# 3.7. List unlinked Supabase users (Only Super Admin)
@router.get("/supabase-users", response_model=APIResponse[List[SupabaseUserOut]])
async def get_unlinked_supabase_users(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_super_admin)
) -> Any:
    """Fetch all users from Supabase Auth that are not linked in PostgreSQL."""
    users = await UserService.list_supabase_users(db)
    return {
        "success": True,
        "message": "Unlinked Supabase users retrieved successfully",
        "data": users
    }

# 3.8. Import existing Supabase user (Only Super Admin)
@router.post("/import", response_model=APIResponse[UserOut])
async def import_existing_user(
    import_in: UserImport,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_super_admin)
) -> Any:
    """Import and link an existing Supabase Authentication user in local database."""
    user = await UserService.import_user(
        db,
        import_in=import_in,
        current_user_id=current_user.id,
        current_user_email=current_user.email
    )
    return {
        "success": True,
        "message": "Existing Supabase user successfully linked.",
        "data": user
    }

# 4. Create user in auth and local DB (Only Super Admin)
@router.post("/", response_model=APIResponse[Dict[str, Any]])
async def create_user_profile(
    user_in: UserCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_super_admin)
) -> Any:
    """Create a new user profile. Provisions gotrue auth first, then links record in local DB."""
    res = await UserService.create_user(
        db, 
        user_in=user_in, 
        current_user_id=current_user.id, 
        current_user_email=current_user.email
    )
    return {
        "success": True,
        "message": "User profile created successfully",
        "data": {
            "user": UserOut.model_validate(res["user"]),
            "password_setup_link": res["password_setup_link"]
        }
    }

# 5. Get details of a single user (Only Super Admin)
@router.get("/{user_id}", response_model=APIResponse[UserOut])
async def read_user_profile(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_super_admin)
) -> Any:
    """Get single user profile details by UUID"""
    user = await UserService.get_user(db, user_id)
    return {
        "success": True,
        "message": "User details retrieved successfully",
        "data": user
    }

# 6. Update user details (Only Super Admin)
@router.put("/{user_id}", response_model=APIResponse[UserOut])
async def update_user_profile(
    user_id: UUID,
    user_in: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_super_admin)
) -> Any:
    """Update user profile. Maps status states, updates credentials, logs audit action."""
    user = await UserService.update_user(
        db, 
        user_id=user_id, 
        user_in=user_in, 
        current_user_id=current_user.id, 
        current_user_email=current_user.email
    )
    return {
        "success": True,
        "message": "User profile updated successfully",
        "data": user
    }

# 7. Soft delete user profile (Only Super Admin)
@router.delete("/{user_id}", response_model=APIResponse[UserOut])
async def delete_user_profile(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_super_admin)
) -> Any:
    """Soft delete user profile. Suspends account, deletes gotrue logins, logs audit trace."""
    user = await UserService.delete_user(
        db, 
        user_id=user_id, 
        current_user_id=current_user.id, 
        current_user_email=current_user.email
    )
    return {
        "success": True,
        "message": "User profile soft-deleted successfully",
        "data": user
    }

# 8. Reset user password (Only Super Admin)
@router.post("/{user_id}/reset-password", response_model=APIResponse[Dict[str, Any]])
async def reset_user_password(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_super_admin)
) -> Any:
    """Triggers gotrue reset password recovery flow, returns link context."""
    res = await UserService.reset_password(
        db, 
        user_id=user_id, 
        current_user_id=current_user.id, 
        current_user_email=current_user.email
    )
    return {
        "success": True,
        "message": "Password reset link generated successfully",
        "data": res
    }
