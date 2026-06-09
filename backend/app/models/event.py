from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.sql import func
from app.database import Base

class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(String(50), index=True, nullable=False)
    event_type = Column(String(50), nullable=False)
    message = Column(String(255), nullable=False)
    timestamp = Column(DateTime, server_default=func.now(), index=True)
