from sqlalchemy import Column, String, Text
from models.base import BaseUUIDModel

class Setting(BaseUUIDModel):
    __tablename__ = "settings"

    key = Column(String, unique=True, index=True, nullable=False)
    value = Column(Text, nullable=True)
