import uuid
from sqlalchemy import Column, DateTime, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
from core.db.base_class import Base

class BaseUUIDModel(Base):
    __abstract__ = True

    # Use UUID primary keys for all tables
    # For SQLite, it maps to String/CHAR(32), for PostgreSQL it maps to UUID.
    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        index=True,
        nullable=False
    )
    
    # Audit timestamps
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True
    )
    updated_at = Column(
        DateTime(timezone=True),
        onupdate=func.now(),
        server_default=func.now(),
        nullable=False
    )
    deleted_at = Column(
        DateTime(timezone=True),
        nullable=True,
        index=True
    )
    
    # Audit actions
    created_by = Column(String, nullable=True)
    updated_by = Column(String, nullable=True)
