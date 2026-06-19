from sqlalchemy import Column, String, Boolean, Float, Text, ForeignKey, DateTime
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class InternEnrollment(BaseUUIDModel):
    __tablename__ = "intern_enrollments"

    batch_id = Column(UUID(as_uuid=True), ForeignKey("internship_batches.id"), nullable=False, index=True)
    intern_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    
    enrollment_status = Column(String, default="Active", nullable=False)  # Active, Completed, Dropped, Suspended
    joined_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    
    current_module_id = Column(UUID(as_uuid=True), ForeignKey("program_modules.id"), nullable=True, index=True)
    
    completed_modules = Column(Text, default="[]", nullable=False)
    completed_activities = Column(Text, default="[]", nullable=False)
    
    certificate_eligibility = Column(Boolean, default=False, nullable=False)
    progress_percentage = Column(Float, default=0.0, nullable=False)
    
    mentor_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)

    # Relationships
    batch = relationship("InternshipBatch", back_populates="enrollments")
    intern = relationship("User", foreign_keys=[intern_id], back_populates="enrollments")
    mentor = relationship("User", foreign_keys=[mentor_id])
    current_module = relationship("ProgramModule")
