from sqlalchemy import Column, String, Text, Integer, Float, Boolean, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel


class ModuleAssignment(BaseUUIDModel):
    """Learning Activity — belongs to a ProgramModule."""
    __tablename__ = "module_assignments"

    module_id = Column(UUID(as_uuid=True), ForeignKey("program_modules.id"), nullable=False, index=True)

    # Identity
    assignment_title = Column(String, nullable=False)
    assignment_description = Column(Text, nullable=True)
    assignment_type = Column(
        String,
        default="Project",
        nullable=False,
    )  # Coding Assignment, Project, Documentation, GitHub Repository,
       # Google Drive Submission, File Upload, External Link, Research Task, Mini Project

    # Rich instructions
    instructions = Column(Text, nullable=True)         # Step-by-step markdown
    checklist = Column(Text, nullable=True)             # JSON array of strings
    expected_output = Column(Text, nullable=True)       # Description of deliverable
    reference_files = Column(Text, nullable=True)       # JSON array of URLs

    # Scoring
    maximum_marks = Column(Integer, default=100, nullable=False)
    weightage = Column(Float, default=0.0, nullable=False)  # Percentage e.g. 25.5

    # Schedule
    due_date = Column(DateTime(timezone=True), nullable=True)

    # Submission configuration
    submission_mode = Column(
        String,
        default="Text Answer",
        nullable=False,
    )  # File Upload, GitHub URL, Google Drive URL, External URL, Text Answer

    # File validation
    allowed_file_types = Column(String, nullable=True)     # Comma-separated e.g. "pdf,zip,py"
    max_file_size_mb = Column(Integer, default=10, nullable=False)
    max_submission_files = Column(Integer, default=1, nullable=False)

    # Resubmission policy
    allow_resubmission = Column(Boolean, default=True, nullable=False)
    max_attempts = Column(Integer, default=3, nullable=False)

    # Visibility & ordering
    is_mandatory = Column(Boolean, default=True, nullable=False)
    display_order = Column(Integer, default=0, nullable=False)

    # Relationships
    module = relationship("ProgramModule", back_populates="activities")
    submissions = relationship(
        "AssignmentSubmission",
        back_populates="assignment",
        cascade="all, delete-orphan",
        order_by="AssignmentSubmission.attempt_number",
    )
