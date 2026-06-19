from pydantic import BaseModel
from typing import Optional
from uuid import UUID
from datetime import date, time, datetime

class AttendanceBase(BaseModel):
    date: date
    check_in: Optional[time] = None
    check_out: Optional[time] = None
    status: Optional[str] = "Present"
    user_id: UUID

class AttendanceCreate(AttendanceBase):
    pass

class AttendanceUpdate(BaseModel):
    check_in: Optional[time] = None
    check_out: Optional[time] = None
    status: Optional[str] = None

class AttendanceOut(AttendanceBase):
    id: UUID
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
        
class CheckInRequest(BaseModel):
    date: date
    time: time

class CheckOutRequest(BaseModel):
    time: time
