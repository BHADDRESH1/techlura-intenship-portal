from sqlalchemy import Column, String
from models.base import BaseUUIDModel

class Role(BaseUUIDModel):
    __tablename__ = "roles"

    name = Column(String, unique=True, index=True, nullable=False) # super_admin, admin, hr, mentor, intern
    description = Column(String, nullable=True)
