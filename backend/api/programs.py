from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional

from api.deps import get_db, get_current_active_superuser
from models.program import Program
from models.user import User
from models.schemas import ProgramOut, ProgramCreate, ProgramUpdate

router = APIRouter()

@router.get("/", response_model=List[ProgramOut])
async def read_programs(
    db: AsyncSession = Depends(get_db),
    status: Optional[str] = "active"
):
    """
    Get all programs. Publicly accessible.
    """
    stmt = select(Program)
    if status:
        stmt = stmt.where(Program.status == status)
    
    res = await db.execute(stmt)
    return res.scalars().all()

@router.get("/{program_id}", response_model=ProgramOut)
async def read_program(
    program_id: int,
    db: AsyncSession = Depends(get_db)
):
    """
    Get details of a specific program. Publicly accessible.
    """
    stmt = select(Program).where(Program.id == program_id)
    res = await db.execute(stmt)
    program = res.scalar_one_or_none()
    if not program:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Program not found"
        )
    return program

@router.post("/", response_model=ProgramOut)
async def create_program(
    program_in: ProgramCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    """
    Create a new internship program. Admin/Super Admin only.
    """
    program = Program(**program_in.model_dump())
    db.add(program)
    await db.flush() # Populate generated ID and timestamp
    return program

@router.put("/{program_id}", response_model=ProgramOut)
async def update_program(
    program_id: int,
    program_in: ProgramUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    """
    Update details of an existing program. Admin/Super Admin only.
    """
    stmt = select(Program).where(Program.id == program_id)
    res = await db.execute(stmt)
    program = res.scalar_one_or_none()
    if not program:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Program not found"
        )
    
    # Update program fields
    update_data = program_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(program, field, value)
        
    db.add(program)
    return program

@router.delete("/{program_id}", response_model=ProgramOut)
async def delete_program(
    program_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_superuser)
):
    """
    Toggle program status to inactive (soft delete) or remove program. Admin/Super Admin only.
    """
    stmt = select(Program).where(Program.id == program_id)
    res = await db.execute(stmt)
    program = res.scalar_one_or_none()
    if not program:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Program not found"
        )
    
    program.status = "inactive"
    db.add(program)
    return program
