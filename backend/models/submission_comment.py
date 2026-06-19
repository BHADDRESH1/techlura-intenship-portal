from sqlalchemy import Column, Text, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel


class SubmissionComment(BaseUUIDModel):
    """Threaded reviewer/intern comment on an assignment submission."""
    __tablename__ = "submission_comments"

    submission_id = Column(UUID(as_uuid=True), ForeignKey("assignment_submissions.id"), nullable=False, index=True)
    author_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)

    # Threading: null parent_id = top-level comment
    parent_id = Column(UUID(as_uuid=True), ForeignKey("submission_comments.id"), nullable=True, index=True)

    comment_text = Column(Text, nullable=False)

    # Relationships
    submission = relationship("AssignmentSubmission", back_populates="comments")
    author = relationship("User")
    replies = relationship(
        "SubmissionComment",
        foreign_keys=[parent_id],
        back_populates="parent",
        cascade="all, delete-orphan",
        order_by="SubmissionComment.created_at",
    )
    parent = relationship(
        "SubmissionComment",
        foreign_keys=[parent_id],
        back_populates="replies",
        remote_side="SubmissionComment.id",
    )
