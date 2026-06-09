from datetime import datetime
from pydantic import BaseModel, ConfigDict

class EventCreate(BaseModel):
    vehicle_id: str
    event_type: str
    message: str

class EventResponse(EventCreate):
    id: int
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)
