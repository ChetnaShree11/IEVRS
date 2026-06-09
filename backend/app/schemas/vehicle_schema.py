"""
Compatibility re-export module.

Older imports in this project referred to `vehicle_schema.py`. The active
schema definitions now live in `vehicle.py`.
"""

from app.schemas.vehicle import (  # noqa: F401
    ClearanceResponse,
    JunctionSummary,
    LocationUpdate,
    TripRequest,
    VehicleCreate,
    VehicleResponse,
)
