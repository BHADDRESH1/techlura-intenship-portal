from sqlalchemy import Column, String, Text, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class Interview(BaseUUIDModel):
    __tablename__ = "interviews"

    scheduled_at = Column(DateTime(timezone=True), nullable=False)
    meeting_link = Column(String, nullable=True)
    feedback = Column(Text, nullable=True)
    
    # Status: Scheduled, Completed, Cancelled
    status = Column(String, default="Scheduled", nullable=False)

    application_id = Column(UUID(as_uuid=True), ForeignKey("applications.id"), nullable=False)
    application = relationship("Application")

    interviewer_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    interviewer = relationship("User")
