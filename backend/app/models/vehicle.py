from sqlalchemy import Column, Integer, String, Float, DateTime, Boolean
from sqlalchemy.sql import func
from app.database import Base


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(String(50), unique=True, index=True, nullable=False)
    vehicle_type = Column(String(20), default="ambulance")  # ambulance | fire_truck | police
    driver_name = Column(String(100), nullable=False)
    driver_phone = Column(String(20), nullable=True)
    status = Column(String(20), default="idle")  # idle | on_route | arrived | inactive | cancelled
    is_online = Column(Boolean, default=False)
    is_demo = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    
    # Monitoring Fields
    last_seen_at = Column(DateTime, default=func.now())
    is_idle = Column(Boolean, default=False)
    assistance_requested = Column(Boolean, default=False)
    assistance_message = Column(String(255), nullable=True)
    completed_at = Column(DateTime, nullable=True)

    # Current position
    current_lat = Column(Float, nullable=True)
    current_lon = Column(Float, nullable=True)

    # Route
    origin_name = Column(String(200), nullable=True)
    origin_lat = Column(Float, nullable=True)
    origin_lon = Column(Float, nullable=True)
    dest_name = Column(String(200), nullable=True)
    dest_lat = Column(Float, nullable=True)
    dest_lon = Column(Float, nullable=True)

    # Trip metrics
    eta_minutes = Column(Float, nullable=True)
    distance_km = Column(Float, nullable=True)
    progress_percent = Column(Float, default=0.0)

    # Timestamps
    trip_started_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
