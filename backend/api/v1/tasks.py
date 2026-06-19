from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, Any
from uuid import UUID

from api.deps import get_db, get_current_active_user, get_current_mentor
from services.task import TaskService
from models.user import User
from schemas.common import APIResponse, PaginatedResponse
from schemas.task import TaskOut, TaskCreate, TaskUpdate
from schemas.assignment import AssignmentOut, AssignmentCreate, AssignmentGradeUpdate

router = APIRouter()

# --- Task Endpoints ---

@router.get("/", response_model=APIResponse[PaginatedResponse[TaskOut]])
async def read_tasks(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    sort: str = Query("due_date"),
    order: str = Query("asc"),
    search: Optional[str] = Query(None),
    program_id: Optional[UUID] = Query(None)
) -> Any:
    """Get all tasks. Supports pagination, sorting, search, and program filter."""
    items, total, p, pages, l = await TaskService.list_tasks(
        db,
        page=page,
        limit=limit,
        sort=sort,
        order=order,
        search=search,
        program_id=program_id
    )
    return {
        "success": True,
        "message": "Tasks retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": p,
            "pages": pages,
            "limit": l
        }
    }

@router.post("/", response_model=APIResponse[TaskOut])
async def create_task(
    task_in: TaskCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_mentor)
) -> Any:
    """Create a new task assignment. Mentors and Admins only."""
    task = await TaskService.create_task(db, task_in=task_in, current_user_email=current_user.email)
    return {
        "success": True,
        "message": "Task track created successfully",
        "data": task
    }

@router.get("/{task_id}", response_model=APIResponse[TaskOut])
async def read_task(
    task_id: UUID,
    db: AsyncSession = Depends(get_db)
) -> Any:
    """Get task details by UUID"""
    task = await TaskService.get_task(db, task_id)
    return {
        "success": True,
        "message": "Task retrieved successfully",
        "data": task
    }


# --- Submissions & Grading ---

@router.post("/submissions", response_model=APIResponse[AssignmentOut])
async def submit_assignment(
    submit_in: AssignmentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Submit / upload assignment for a task. Logged-in intern candidates only."""
    assignment = await TaskService.submit_assignment(
        db, user_id=current_user.id, submit_in=submit_in
    )
    return {
        "success": True,
        "message": "Assignment submitted successfully",
        "data": assignment
    }

@router.put("/submissions/{submission_id}/grade", response_model=APIResponse[AssignmentOut])
async def grade_submission(
    submission_id: UUID,
    grade_in: AssignmentGradeUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_mentor)
) -> Any:
    """Grade intern assignment submission. Mentors and Admins only."""
    assignment = await TaskService.grade_assignment(
        db, assignment_id=submission_id, grade_in=grade_in, current_user_email=current_user.email
    )
    return {
        "success": True,
        "message": "Assignment graded successfully",
        "data": assignment
    }

@router.get("/submissions/list", response_model=APIResponse[PaginatedResponse[AssignmentOut]])
async def read_submissions(
    db: AsyncSession = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    task_id: Optional[UUID] = Query(None),
    user_id: Optional[UUID] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(get_current_active_user)
) -> Any:
    """Get submissions. Supports pagination, filters. Standard interns can only view their own."""
    role_name = current_user.role.name if current_user.role else None
    if not current_user.is_superuser and role_name not in ["mentor", "admin", "super_admin"]:
        user_id = current_user.id

    items, total, p, pages, l = await TaskService.list_submissions(
        db,
        page=page,
        limit=limit,
        task_id=task_id,
        user_id=user_id,
        status=status
    )
    return {
        "success": True,
        "message": "Submissions retrieved successfully",
        "data": {
            "items": items,
            "total": total,
            "page": p,
            "pages": pages,
            "limit": l
        }
    }
