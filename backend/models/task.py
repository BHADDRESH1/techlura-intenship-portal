from sqlalchemy import Column, String, Text, Date, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class Task(BaseUUIDModel):
    __tablename__ = "tasks"

    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    due_date = Column(Date, index=True, nullable=False)
    
    # Status: active, archived
    status = Column(String, default="active", nullable=False)

    program_id = Column(UUID(as_uuid=True), ForeignKey("internship_programs.id"), nullable=False)
    program = relationship("Program")
