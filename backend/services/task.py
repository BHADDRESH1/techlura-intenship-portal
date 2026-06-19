from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Tuple, Optional, Dict, Any
from uuid import UUID
from datetime import date

from repositories.task import task_repo
from repositories.assignment import assignment_repo
from models.task import Task
from models.assignment import Assignment
from schemas.task import TaskCreate, TaskUpdate
from schemas.assignment import AssignmentCreate, AssignmentGradeUpdate
from core.exceptions import NotFoundException, TechluraException

class TaskService:
    @staticmethod
    async def list_tasks(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "due_date",
        order: str = "asc",
        search: Optional[str] = None,
        program_id: Optional[UUID] = None
    ) -> Tuple[List[Task], int, int, int, int]:
        """Fetch tasks list with filters"""
        filters = {}
        if program_id:
            filters["program_id"] = program_id
            
        search_fields = ["title", "description"]
        return await task_repo.get_multi_with_program(
            db,
            page=page,
            limit=limit,
            sort=sort,
            order=order,
            search=search,
            search_fields=search_fields,
            filters=filters
        )

    @staticmethod
    async def create_task(db: AsyncSession, *, task_in: TaskCreate, current_user_email: str) -> Task:
        """Create new learning task"""
        task = await task_repo.create(db, obj_in=task_in, created_by=current_user_email)
        await db.flush()
        task_id = task.id
        db.expire(task)
        return await task_repo.get_with_program(db, task_id)

    @staticmethod
    async def get_task(db: AsyncSession, task_id: UUID) -> Task:
        """Get task details"""
        task = await task_repo.get(db, task_id)
        if not task:
            raise NotFoundException("Task not found")
        return task

    @staticmethod
    async def submit_assignment(
        db: AsyncSession, *, user_id: UUID, submit_in: AssignmentCreate
    ) -> Assignment:
        """Submit assignment for a task"""
        # Validate task exists
        task = await task_repo.get(db, submit_in.task_id)
        if not task:
            raise NotFoundException("Task not found")
            
        # Check if already submitted
        filters = {"task_id": submit_in.task_id, "user_id": user_id}
        existing, _, _, _, _ = await assignment_repo.get_multi(db, filters=filters)
        if existing:
            # Update existing submission
            assignment = existing[0]
            assignment.submission_url = submit_in.submission_url
            assignment.status = "Submitted"
            db.add(assignment)
        else:
            # Create new submission record
            assignment = Assignment(
                submission_url=submit_in.submission_url,
                task_id=submit_in.task_id,
                user_id=user_id,
                status="Submitted"
            )
            db.add(assignment)
            
        await db.flush()
        return await assignment_repo.get_with_relations(db, assignment.id)

    @staticmethod
    async def grade_assignment(
        db: AsyncSession, *, assignment_id: UUID, grade_in: AssignmentGradeUpdate, current_user_email: str
    ) -> Assignment:
        """Grade submission as a mentor"""
        assignment = await assignment_repo.get(db, assignment_id)
        if not assignment:
            raise NotFoundException("Submission record not found")
            
        assignment.grade = grade_in.grade
        assignment.feedback = grade_in.feedback
        assignment.status = "Gradaded"
        
        await assignment_repo.update(
            db,
            db_obj=assignment,
            obj_in={},
            updated_by=current_user_email
        )
        return await assignment_repo.get_with_relations(db, assignment.id)

    @staticmethod
    async def list_submissions(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        task_id: Optional[UUID] = None,
        user_id: Optional[UUID] = None,
        status: Optional[str] = None
    ) -> Tuple[List[Assignment], int, int, int, int]:
        """Fetch list of assignment submissions"""
        filters = {}
        if task_id:
            filters["task_id"] = task_id
        if user_id:
            filters["user_id"] = user_id
        if status:
            filters["status"] = status
            
        return await assignment_repo.get_multi_with_relations(
            db,
            page=page,
            limit=limit,
            filters=filters
        )
