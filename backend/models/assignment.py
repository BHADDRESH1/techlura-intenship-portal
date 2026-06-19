from sqlalchemy import Column, String, Text, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class Assignment(BaseUUIDModel):
    __tablename__ = "assignments"

    submission_url = Column(String, nullable=False)
    grade = Column(String, nullable=True)
    feedback = Column(Text, nullable=True)
    
    # Status: Submitted, Under Review, Graded
    status = Column(String, default="Submitted", nullable=False)

    task_id = Column(UUID(as_uuid=True), ForeignKey("tasks.id"), nullable=False)
    task = relationship("Task")

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    user = relationship("User")
