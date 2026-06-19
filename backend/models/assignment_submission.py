from sqlalchemy import Column, String, Text, Integer, Boolean, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel


class AssignmentSubmission(BaseUUIDModel):
    """Intern submission against a ModuleAssignment (Learning Activity)."""
    __tablename__ = "assignment_submissions"

    assignment_id = Column(UUID(as_uuid=True), ForeignKey("module_assignments.id"), nullable=False, index=True)
    intern_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)

    # Submission content
    submission_type = Column(String, nullable=True)    # Mirrors assignment.submission_mode
    submission_url = Column(String, nullable=True)     # File/link URL
    text_answer = Column(Text, nullable=True)          # For text-mode submissions

    # Intern notes
    remarks = Column(Text, nullable=True)

    # Workflow timestamps
    submitted_at = Column(DateTime(timezone=True), nullable=True)   # Set when status → Submitted
    reviewed_at = Column(DateTime(timezone=True), nullable=True)    # Set when reviewer acts

    # Review
    reviewer_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    marks = Column(Integer, nullable=True)
    feedback = Column(Text, nullable=True)

    # Status lifecycle:
    # Pending → Draft → Submitted → Under Review → Approved | Rejected | Needs Revision
    status = Column(String, default="Pending", nullable=False, index=True)

    # Attempt tracking (auto-incremented per intern per assignment)
    attempt_number = Column(Integer, default=1, nullable=False)

    # Relationships
    assignment = relationship("ModuleAssignment", back_populates="submissions")
    intern = relationship("User", foreign_keys=[intern_id])
    reviewer = relationship("User", foreign_keys=[reviewer_id])
    comments = relationship(
        "SubmissionComment",
        back_populates="submission",
        cascade="all, delete-orphan",
        order_by="SubmissionComment.created_at",
    )
