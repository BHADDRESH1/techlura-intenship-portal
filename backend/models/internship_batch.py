from sqlalchemy import Column, String, Integer, ForeignKey, DateTime
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class InternshipBatch(BaseUUIDModel):
    __tablename__ = "internship_batches"

    program_id = Column(UUID(as_uuid=True), ForeignKey("internship_programs.id"), nullable=False, index=True)
    batch_name = Column(String, nullable=False)
    batch_code = Column(String, unique=True, index=True, nullable=False)
    description = Column(String, nullable=True)
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    max_interns = Column(Integer, default=50, nullable=False)
    current_strength = Column(Integer, default=0, nullable=False)
    batch_status = Column(String, default="Draft", nullable=False)  # Draft, Open, Closed, Completed, Archived
    primary_mentor_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    secondary_mentor_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)

    # Relationships
    program = relationship("Program", back_populates="batches")
    primary_mentor = relationship("User", foreign_keys=[primary_mentor_id])
    secondary_mentor = relationship("User", foreign_keys=[secondary_mentor_id])
    enrollments = relationship("InternEnrollment", back_populates="batch", cascade="all, delete-orphan")
