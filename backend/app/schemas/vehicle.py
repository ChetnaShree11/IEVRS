from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class VehicleCreate(BaseModel):
    vehicle_id: str
    vehicle_type: str = "ambulance"
    driver_name: str
    driver_phone: Optional[str] = None


class TripRequest(BaseModel):
    vehicle_type: str = "ambulance"
    driver_name: str = "Unknown"
    origin_name: Optional[str] = "Origin"
    origin_lat: float
    origin_lon: float
    dest_name: Optional[str] = "Destination"
    dest_lat: float
    dest_lon: float
    is_demo: bool = False


class LocationUpdate(BaseModel):
    lat: float
    lon: float
    speed: Optional[float] = 60.0
    source: Optional[str] = None


class VehicleResponse(BaseModel):
    id: int
    vehicle_id: str
    vehicle_type: str
    driver_name: str
    driver_phone: Optional[str]
    status: str
    is_online: bool = False
    is_demo: bool = False
    current_lat: Optional[float]
    current_lon: Optional[float]
    origin_name: Optional[str]
    origin_lat: Optional[float]
    origin_lon: Optional[float]
    dest_name: Optional[str]
    dest_lat: Optional[float]
    dest_lon: Optional[float]
    eta_minutes: Optional[float]
    distance_km: Optional[float]
    progress_percent: float
    trip_started_at: Optional[datetime]
    last_seen_at: Optional[datetime]
    is_idle: bool = False
    assistance_requested: bool = False
    assistance_message: Optional[str] = None
    created_at: Optional[datetime]

    model_config = ConfigDict(from_attributes=True)


class JunctionSummary(BaseModel):
    junction_id: str
    junction_name: str
    lat: float
    lon: float
    route_order: int
    route_index: int
    snap_distance_m: float


class ClearanceResponse(BaseModel):
    vehicle_id: str
    vehicle_type: Optional[str] = None
    route_polyline: List[List[float]] = Field(default_factory=list)
    planned_junctions: List[JunctionSummary] = Field(default_factory=list)
    remaining_junctions: List[JunctionSummary] = Field(default_factory=list)
    next_junction: Optional[JunctionSummary] = None
    clearance_status: str = "idle"
    clearance_junctions: List[JunctionSummary] = Field(default_factory=list)
    clearance_junction_ids: List[str] = Field(default_factory=list)
