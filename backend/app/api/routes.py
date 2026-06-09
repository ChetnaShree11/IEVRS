"""
IEVRS API routes for routing, tracking, and route clearance.
"""
import json
import asyncio
from datetime import datetime, timezone, timedelta
from typing import List

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
)
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db, SessionLocal
from app.models.vehicle import Vehicle
from app.models.event import Event
from app.schemas.event_schema import EventCreate, EventResponse
from app.schemas.vehicle import (
    ClearanceResponse,
    LocationUpdate,
    TripRequest,
    VehicleCreate,
    VehicleResponse,
)
from app.services.clearance import clearance_service
from app.services.junctions import JUNCTIONS
from app.services.routing import get_route, haversine
from app.services.tracking import manager

# Memory for monitoring
_vehicle_last_locs = {}  # {vehicle_id: (lat, lon, timestamp)}

router = APIRouter()


def _load_vehicle_or_404(vehicle_id: str, db: Session) -> Vehicle:
    vehicle = db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()
    if not vehicle:
        raise HTTPException(404, "Vehicle not found")
    return vehicle


PREDEFINED_PROFILES = {
    "AMB-001-QKKG": {
        "driver_name": "Rahul Sharma",
        "vehicle_type": "ambulance",
        "driver_phone": "+91 9876543210"
    },
    "AMB-002-BFZR": {
        "driver_name": "Aman Verma",
        "vehicle_type": "ambulance",
        "driver_phone": "+91 9876543211"
    },
    "POL-001-XTKA": {
        "driver_name": "Priya Singh",
        "vehicle_type": "police",
        "driver_phone": "+91 9876543212"
    },
    "POL-002-ZXCV": {
        "driver_name": "Arjun Singh",
        "vehicle_type": "police",
        "driver_phone": "+91 9876543213"
    },
    "FIRE-001-LMNP": {
        "driver_name": "Rohan Gupta",
        "vehicle_type": "fire_truck",
        "driver_phone": "+91 9876543214"
    },
    "FIRE-002-ASDF": {
        "driver_name": "Neha Kapoor",
        "vehicle_type": "fire_truck",
        "driver_phone": "+91 9876543215"
    }
}


def _get_or_create_vehicle(vehicle_id: str, db: Session, vehicle_type: str = "ambulance", driver_name: str = "Unknown", is_demo: bool = False) -> Vehicle:
    v_upper = vehicle_id.upper()
    profile = None
    mapped_id = vehicle_id
    
    for pk, pv in PREDEFINED_PROFILES.items():
        pk_parts = pk.split("-")
        v_parts = v_upper.split("-")
        if v_upper == pk or (len(v_parts) >= 2 and len(pk_parts) >= 2 and v_parts[0] == pk_parts[0] and v_parts[1] == pk_parts[1]):
            profile = pv
            mapped_id = pk
            break

    vehicle = db.query(Vehicle).filter(Vehicle.vehicle_id == mapped_id).first()
    if not vehicle:
        if profile:
            vehicle = Vehicle(
                vehicle_id=mapped_id, 
                vehicle_type=profile["vehicle_type"], 
                driver_name=profile["driver_name"], 
                driver_phone=profile["driver_phone"],
                is_demo=is_demo
            )
        else:
            vehicle = Vehicle(
                vehicle_id=mapped_id, 
                vehicle_type=vehicle_type, 
                driver_name=driver_name, 
                is_demo=is_demo
            )
        db.add(vehicle)
        db.commit()
        db.refresh(vehicle)
    else:
        if profile:
            vehicle.driver_name = profile["driver_name"]
            vehicle.vehicle_type = profile["vehicle_type"]
            vehicle.driver_phone = profile["driver_phone"]
            db.commit()
            db.refresh(vehicle)
    return vehicle


@router.get("/vehicles", response_model=List[VehicleResponse], tags=["vehicles"])
def list_vehicles(all: bool = False, db: Session = Depends(get_db)):
    if all:
        return db.query(Vehicle).all()
    return db.query(Vehicle).filter(Vehicle.status.in_(["on_route", "active"])).all()


@router.get("/vehicles/{vehicle_id}", response_model=VehicleResponse, tags=["vehicles"])
def get_vehicle(vehicle_id: str, db: Session = Depends(get_db)):
    return _load_vehicle_or_404(vehicle_id, db)


@router.get("/vehicles/{vehicle_id}/clearance", response_model=ClearanceResponse, tags=["vehicles"])
def get_vehicle_clearance(vehicle_id: str, db: Session = Depends(get_db)):
    vehicle = db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()
    if not vehicle:
        return ClearanceResponse(vehicle_id=vehicle_id, clearance_status="idle")
    return clearance_service.get_clearance(vehicle_id, vehicle.vehicle_type)


async def perform_location_update(vehicle_id: str, lat: float, lon: float, speed: float, source: str, db: Session):
    vehicle = _load_vehicle_or_404(vehicle_id, db)

    vehicle.current_lat = lat
    vehicle.current_lon = lon

    is_arrived_now = False

    if vehicle.status == "on_route" and vehicle.origin_lat and vehicle.dest_lat:
        total = haversine(vehicle.origin_lat, vehicle.origin_lon, vehicle.dest_lat, vehicle.dest_lon)
        remaining = haversine(lat, lon, vehicle.dest_lat, vehicle.dest_lon)

        progress = max(0.0, min(100.0, (1 - remaining / total) * 100)) if total > 0 else 0.0
        vehicle.progress_percent = round(progress, 1)
        vehicle.eta_minutes = round((remaining / (speed or 60.0)) * 60, 1)

        if remaining < 0.1:
            vehicle.status = "arrived"
            vehicle.progress_percent = 100.0
            is_arrived_now = True

    vehicle.last_seen_at = datetime.now(timezone.utc)
    _vehicle_last_locs[vehicle_id] = (lat, lon, datetime.now(timezone.utc))

    db_events = []
    if source == "manual_push":
        db_events.append(Event(
            vehicle_id=vehicle_id,
            event_type="info",
            message=f"GPS location pushed from {vehicle_id}"
        ))
    elif source == "share_location":
        db_events.append(Event(
            vehicle_id=vehicle_id,
            event_type="info",
            message=f"GPS location shared by {vehicle_id}"
        ))

    if is_arrived_now:
        db_events.append(Event(
            vehicle_id=vehicle_id,
            event_type="success",
            message=f"{vehicle_id} arrived at destination: {vehicle.dest_name or 'Destination'}"
        ))

    for ev in db_events:
        db.add(ev)

    db.commit()

    for ev in db_events:
        db.refresh(ev)

    clearance, clearance_changed = clearance_service.update_position(vehicle_id, lat, lon)
    if vehicle.status == "arrived":
        clearance = clearance_service.end_route(vehicle_id, vehicle.vehicle_type)
        clearance_changed = True

    await manager.broadcast_vehicle_update({
        "vehicle_id": vehicle_id,
        "vehicle_type": vehicle.vehicle_type,
        "driver_name": vehicle.driver_name,
        "status": vehicle.status,
        "lat": lat,
        "lon": lon,
        "eta_minutes": vehicle.eta_minutes,
        "progress_percent": vehicle.progress_percent,
        "clearance_status": clearance["clearance_status"] if clearance else "idle",
        "next_junction": clearance["next_junction"] if clearance else None,
        "remaining_junctions": clearance["remaining_junctions"] if clearance else [],
        "trigger_event": source
    })

    if clearance and clearance_changed:
        await manager.broadcast_clearance_update(clearance)

    for ev in db_events:
        await manager.broadcast_to_admins({
            "type": "new_event",
            "data": {
                "id": ev.id,
                "vehicle_id": vehicle_id,
                "event_type": ev.event_type,
                "message": ev.message,
                "timestamp": ev.timestamp.isoformat()
            }
        })

    ack_payload = {
        "type": "location_ack",
        "eta_minutes": vehicle.eta_minutes,
        "progress_percent": vehicle.progress_percent,
        "status": vehicle.status,
        "clearance_status": clearance["clearance_status"] if clearance else "idle",
        "next_junction": clearance["next_junction"] if clearance else None,
        "remaining_junction_count": len(clearance["remaining_junctions"]) if clearance else 0,
        "clearance": clearance,
    }
    await manager.send_to_vehicle(vehicle_id, ack_payload)

    return vehicle, clearance


@router.post("/vehicles/{vehicle_id}/trip", tags=["vehicles"])
async def start_trip(vehicle_id: str, trip: TripRequest, db: Session = Depends(get_db)):
    vehicle = _get_or_create_vehicle(vehicle_id, db, trip.vehicle_type, trip.driver_name, trip.is_demo)
    route = await get_route(trip.origin_lat, trip.origin_lon, trip.dest_lat, trip.dest_lon)
    clearance = clearance_service.start_route(vehicle_id, vehicle.vehicle_type, route.get("polyline", []))

    vehicle.status = "on_route"
    vehicle.origin_name = trip.origin_name
    vehicle.origin_lat = trip.origin_lat
    vehicle.origin_lon = trip.origin_lon
    vehicle.dest_name = trip.dest_name
    vehicle.dest_lat = trip.dest_lat
    vehicle.dest_lon = trip.dest_lon
    vehicle.current_lat = trip.origin_lat
    vehicle.current_lon = trip.origin_lon
    vehicle.eta_minutes = route["duration_minutes"]
    vehicle.distance_km = route["distance_km"]
    vehicle.progress_percent = 0.0
    vehicle.trip_started_at = datetime.now(timezone.utc)
    vehicle.last_seen_at = datetime.now(timezone.utc)
    
    db_event = Event(
        vehicle_id=vehicle_id,
        event_type="info",
        message=f"Trip started: {vehicle_id} is en route to {trip.dest_name}"
    )
    db.add(db_event)
    
    db.commit()
    db.refresh(vehicle)
    db.refresh(db_event)

    await manager.broadcast_vehicle_update({
        "vehicle_id": vehicle_id,
        "vehicle_type": vehicle.vehicle_type,
        "driver_name": vehicle.driver_name,
        "status": "on_route",
        "lat": trip.origin_lat,
        "lon": trip.origin_lon,
        "origin": {"lat": trip.origin_lat, "lon": trip.origin_lon, "name": trip.origin_name},
        "destination": {"lat": trip.dest_lat, "lon": trip.dest_lon, "name": trip.dest_name},
        "route": route,
        "eta_minutes": route["duration_minutes"],
        "distance_km": route["distance_km"],
        "progress_percent": 0.0,
        "clearance_status": clearance["clearance_status"],
        "next_junction": clearance["next_junction"],
        "remaining_junctions": clearance["remaining_junctions"],
    })
    await manager.broadcast_clearance_update(clearance)
    await manager.broadcast_to_admins({
        "type": "new_event",
        "data": {
            "id": db_event.id,
            "vehicle_id": vehicle_id,
            "event_type": "info",
            "message": f"Trip started: {vehicle_id} is en route to {trip.dest_name}",
            "timestamp": db_event.timestamp.isoformat()
        }
    })

    return {
        "vehicle_id": vehicle_id,
        "route": route,
        "eta_minutes": route["duration_minutes"],
        "clearance": clearance,
    }


@router.post("/vehicles/{vehicle_id}/location", tags=["vehicles"])
async def update_location(vehicle_id: str, loc: LocationUpdate, db: Session = Depends(get_db)):
    vehicle, clearance = await perform_location_update(
        vehicle_id=vehicle_id,
        lat=loc.lat,
        lon=loc.lon,
        speed=loc.speed,
        source=loc.source,
        db=db
    )
    return {
        "ok": True,
        "progress_percent": vehicle.progress_percent,
        "eta_minutes": vehicle.eta_minutes,
        "clearance": clearance,
    }


@router.post("/vehicles/{vehicle_id}/end-trip", tags=["vehicles"])
async def end_trip(vehicle_id: str, db: Session = Depends(get_db)):
    vehicle = _load_vehicle_or_404(vehicle_id, db)

    vehicle.status = "inactive"
    vehicle.is_active = False
    vehicle.completed_at = datetime.now(timezone.utc)
    vehicle.progress_percent = 0.0
    db.commit()

    clearance = clearance_service.end_route(vehicle_id, vehicle.vehicle_type)
    await manager.broadcast_vehicle_update({
        "vehicle_id": vehicle_id,
        "vehicle_type": vehicle.vehicle_type,
        "status": "inactive",
        "is_active": False,
        "clearance_status": "idle",
        "remaining_junctions": [],
        "next_junction": None,
    })
    await manager.broadcast_clearance_update(clearance)
    return {"ok": True, "clearance": clearance}


@router.post("/vehicles/{vehicle_id}/cancel-trip", tags=["vehicles"])
async def cancel_trip(vehicle_id: str, db: Session = Depends(get_db)):
    vehicle = db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()
    if not vehicle:
        return {"ok": True}

    vehicle.status = "inactive"
    vehicle.is_active = False
    vehicle.completed_at = datetime.now(timezone.utc)
    vehicle.progress_percent = 0.0
    db.commit()

    clearance = clearance_service.end_route(vehicle_id, vehicle.vehicle_type)
    await manager.broadcast_vehicle_update({
        "vehicle_id": vehicle_id,
        "vehicle_type": vehicle.vehicle_type,
        "status": "inactive",
        "is_active": False,
        "clearance_status": "idle",
        "remaining_junctions": [],
        "next_junction": None,
    })
    await manager.broadcast_clearance_update(clearance)
    return {"ok": True, "clearance": clearance}


@router.delete("/vehicles/{vehicle_id}", tags=["vehicles"])
async def delete_vehicle(vehicle_id: str, db: Session = Depends(get_db)):
    """Permanently delete a vehicle from the system roster (admin function)."""
    vehicle = db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()
    if not vehicle:
        raise HTTPException(404, "Vehicle not found")

    clearance = clearance_service.end_route(vehicle_id, vehicle.vehicle_type)
    db.delete(vehicle)
    db.commit()

    await manager.broadcast_vehicle_update({
        "vehicle_id": vehicle_id,
        "status": "inactive",
        "is_active": False,
        "clearance_status": "idle",
        "remaining_junctions": [],
        "next_junction": None,
    })
    await manager.broadcast_clearance_update(clearance)
    await manager.broadcast_to_admins({
        "type": "vehicle_removed",
        "data": {"vehicle_id": vehicle_id}
    })
    return {"ok": True}


@router.get("/route", tags=["routing"])
async def route_endpoint(origin_lat: float, origin_lon: float, dest_lat: float, dest_lon: float):
    return await get_route(origin_lat, origin_lon, dest_lat, dest_lon)


class AssistancePayload(BaseModel):
    type: str
    quick_messages: List[str]
    custom_note: str
    final_message: str

@router.post("/vehicles/{vehicle_id}/assistance", tags=["vehicles"])
async def request_assistance(vehicle_id: str, payload: AssistancePayload, db: Session = Depends(get_db)):
    vehicle = _load_vehicle_or_404(vehicle_id, db)
    vehicle.assistance_requested = True
    vehicle.assistance_message = payload.final_message
    vehicle.last_seen_at = datetime.now(timezone.utc)
    db.commit()
    
    # Store the payload as JSON in the event message
    payload_json = json.dumps({
        "type": payload.type,
        "quick_messages": payload.quick_messages,
        "custom_note": payload.custom_note,
        "final_message": payload.final_message
    })
    db_event = Event(
        vehicle_id=vehicle_id,
        event_type="emergency",
        message=payload_json
    )
    db.add(db_event)
    db.commit()
    db.refresh(db_event)

    await manager.broadcast_vehicle_update({
        "vehicle_id": vehicle_id,
        "assistance_requested": True,
        "assistance_message": payload.final_message,
        "last_seen_at": vehicle.last_seen_at.isoformat()
    })
    
    await manager.broadcast_to_admins({
        "type": "new_event",
        "data": {
            "id": db_event.id,
            "vehicle_id": vehicle_id,
            "event_type": "emergency",
            "message": payload_json,
            "timestamp": db_event.timestamp.isoformat()
        }
    })
    return {"ok": True}


@router.post("/vehicles/{vehicle_id}/acknowledge-assistance", tags=["vehicles"])
async def acknowledge_assistance(vehicle_id: str, db: Session = Depends(get_db)):
    vehicle = _load_vehicle_or_404(vehicle_id, db)
    vehicle.assistance_requested = False
    db.commit()
    
    await manager.broadcast_vehicle_update({
        "vehicle_id": vehicle_id,
        "assistance_requested": False
    })
    return {"ok": True}


@router.post("/vehicles/{vehicle_id}/ping", tags=["vehicles"])
async def ping_vehicle(vehicle_id: str, db: Session = Depends(get_db)):
    """Send a ping command to the vehicle's WebSocket client."""
    _load_vehicle_or_404(vehicle_id, db)
    sent = await manager.send_to_vehicle(vehicle_id, {
        "type": "admin_command",
        "command": "ping",
        "message": "Admin is checking your connection. Please respond.",
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    if not sent:
        raise HTTPException(409, "Driver panel is not connected for this vehicle")
    return {"ok": True}


@router.post("/vehicles/{vehicle_id}/request-location", tags=["vehicles"])
async def request_vehicle_location(vehicle_id: str, db: Session = Depends(get_db)):
    """Ask the vehicle's client to immediately send a GPS location update."""
    _load_vehicle_or_404(vehicle_id, db)
    sent = await manager.send_to_vehicle(vehicle_id, {
        "type": "admin_command",
        "command": "request_location",
        "message": "Admin has requested an immediate location update.",
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    if not sent:
        raise HTTPException(409, "Driver panel is not connected for this vehicle")
    return {"ok": True}


@router.get("/junctions", tags=["junctions"])
def list_junctions():
    return JUNCTIONS


@router.get("/stats", tags=["stats"])
def get_stats(db: Session = Depends(get_db)):
    vehicles = db.query(Vehicle).all()
    return {
        "total_vehicles": len(vehicles),
        "on_route": sum(1 for vehicle in vehicles if vehicle.status == "on_route"),
        "idle": sum(1 for vehicle in vehicles if vehicle.status == "idle"),
        "arrived": sum(1 for vehicle in vehicles if vehicle.status == "arrived"),
        "junctions_monitored": len(JUNCTIONS),
        "connected_admins": manager.admin_count,
        "connected_vehicles": manager.vehicle_count,
        "active_clearance_routes": sum(
            1 for state in clearance_service._active_routes.values()
            if state.clearance_status == "active"
        ),
        "by_type": {
            "ambulance": sum(1 for vehicle in vehicles if vehicle.vehicle_type == "ambulance"),
            "fire_truck": sum(1 for vehicle in vehicles if vehicle.vehicle_type == "fire_truck"),
            "police": sum(1 for vehicle in vehicles if vehicle.vehicle_type == "police"),
        },
    }


@router.get("/events", response_model=List[EventResponse], tags=["events"])
def list_events(limit: int = 50, db: Session = Depends(get_db)):
    return db.query(Event).order_by(Event.timestamp.desc()).limit(limit).all()


@router.post("/events", response_model=EventResponse, tags=["events"])
async def create_event(event: EventCreate, db: Session = Depends(get_db)):
    db_event = Event(**event.dict())
    db.add(db_event)
    db.commit()
    db.refresh(db_event)

    await manager.broadcast_to_admins({
        "type": "new_event",
        "data": {
            "id": db_event.id,
            "vehicle_id": db_event.vehicle_id,
            "event_type": db_event.event_type,
            "message": db_event.message,
            "timestamp": db_event.timestamp.isoformat()
        }
    })

    return db_event


@router.delete("/events/{event_id}", tags=["events"])
def delete_event(event_id: int, db: Session = Depends(get_db)):
    """Permanently delete a single event log entry by ID."""
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event:
        raise HTTPException(404, "Event not found")
    db.delete(event)
    db.commit()
    return {"ok": True}


@router.delete("/events", tags=["events"])
def clear_all_events(db: Session = Depends(get_db)):
    """Permanently delete ALL event log entries."""
    db.query(Event).delete()
    db.commit()
    return {"ok": True, "deleted": "all"}


@router.websocket("/ws/vehicle/{vehicle_id}")
async def vehicle_ws(ws: WebSocket, vehicle_id: str):
    await manager.connect_vehicle(vehicle_id, ws)
    
    db = SessionLocal()
    try:
        vehicle = db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()
        if not vehicle:
            vehicle = Vehicle(vehicle_id=vehicle_id, driver_name="Unknown")
            db.add(vehicle)
        vehicle.is_online = True
        db.commit()
        db.refresh(vehicle)
    finally:
        db.close()
        
    await manager.broadcast_vehicle_update({
        "vehicle_id": vehicle_id,
        "is_online": True,
    })

    await ws.send_text(json.dumps({"type": "connected", "vehicle_id": vehicle_id}))
    try:
        while True:
            raw = await ws.receive_text()
            msg = json.loads(raw)
            if msg.get("type") == "ping":
                # Update last_seen
                db = SessionLocal()
                try:
                    v = db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()
                    if v:
                        v.last_seen_at = datetime.now(timezone.utc)
                        db.commit()
                finally:
                    db.close()
                await ws.send_text(json.dumps({"type": "pong"}))
            elif msg.get("type") == "ping_admin":
                db = SessionLocal()
                try:
                    v = db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()
                    if v:
                        v.last_seen_at = datetime.now(timezone.utc)
                        
                        db_event = Event(
                            vehicle_id=vehicle_id,
                            event_type="info",
                            message=f"{vehicle_id} pinged control center"
                        )
                        db.add(db_event)
                        db.commit()
                        db.refresh(v)
                        db.refresh(db_event)
                        
                        await manager.broadcast_to_admins({
                            "type": "new_event",
                            "data": {
                                "id": db_event.id,
                                "vehicle_id": vehicle_id,
                                "event_type": "info",
                                "message": f"{vehicle_id} pinged control center",
                                "timestamp": db_event.timestamp.isoformat()
                            }
                        })
                        
                        await manager.broadcast_vehicle_update({
                            "vehicle_id": vehicle_id,
                            "last_seen_at": v.last_seen_at.isoformat(),
                            "ping_received": True
                        })
                finally:
                    db.close()
                await ws.send_text(json.dumps({"type": "pong"}))
            elif msg.get("type") in ("location_update", "share_location"):
                lat = msg.get("lat")
                lon = msg.get("lon")
                speed = msg.get("speed", 60.0)
                source = msg.get("source") or ("share_location" if msg.get("type") == "share_location" else None)
                db = SessionLocal()
                try:
                    await perform_location_update(
                        vehicle_id=vehicle_id,
                        lat=lat,
                        lon=lon,
                        speed=speed,
                        source=source,
                        db=db
                    )
                except Exception as e:
                    print(f"WS location update failed: {e}")
                finally:
                    db.close()
    except WebSocketDisconnect:
        manager.disconnect_vehicle(vehicle_id)
        
        db = SessionLocal()
        try:
            vehicle = db.query(Vehicle).filter(Vehicle.vehicle_id == vehicle_id).first()
            if vehicle:
                vehicle.is_online = False
                db.commit()
        finally:
            db.close()
            
        await manager.broadcast_vehicle_update({
            "vehicle_id": vehicle_id,
            "is_online": False,
        })


@router.websocket("/ws/admin")
async def admin_ws(ws: WebSocket):
    await manager.connect_admin(ws)
    await ws.send_text(json.dumps({"type": "connected", "role": "admin"}))
    try:
        while True:
            raw = await ws.receive_text()
            msg = json.loads(raw)
            if msg.get("type") == "ping":
                await ws.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        manager.disconnect_admin(ws)


async def monitor_vehicles():
    """Background task to detect connection loss and idle vehicles."""
    while True:
        await asyncio.sleep(20)
        db = SessionLocal()
        try:
            now = datetime.now(timezone.utc)
            # Only monitor active/on_route vehicles
            active_vehicles = db.query(Vehicle).filter(Vehicle.status.in_(["on_route", "active"])).all()
            
            for v in active_vehicles:
                # 1. Connection Loss Detection (3 minutes)
                ls = v.last_seen_at.replace(tzinfo=timezone.utc) if v.last_seen_at else None
                if ls and (now - ls).total_seconds() > 180:
                    if v.is_online:
                        v.is_online = False
                        msg = f"Network Lost: Vehicle {v.vehicle_id} stopped responding."
                        event = Event(vehicle_id=v.vehicle_id, event_type="warning", message=msg)
                        db.add(event)
                        await manager.broadcast_to_admins({
                            "type": "new_event",
                            "data": {
                                "vehicle_id": v.vehicle_id,
                                "event_type": "warning",
                                "message": msg,
                                "timestamp": now.isoformat()
                            }
                        })
                
                # 2. Idle / Stuck Detection (2 minutes)
                last_loc = _vehicle_last_locs.get(v.vehicle_id)
                if last_loc:
                    lat, lon, ts = last_loc
                    ts = ts.replace(tzinfo=timezone.utc)
                    if (now - ts).total_seconds() > 120 and v.status == "on_route":
                        if not v.is_idle:
                            v.is_idle = True
                            msg = f"Vehicle Stuck: {v.vehicle_id} hasn't moved for 2 minutes."
                            event = Event(vehicle_id=v.vehicle_id, event_type="emergency", message=msg)
                            db.add(event)
                            await manager.broadcast_to_admins({
                                "type": "new_event",
                                "data": {
                                    "vehicle_id": v.vehicle_id,
                                    "event_type": "emergency",
                                    "message": msg,
                                    "timestamp": now.isoformat()
                                }
                            })
                elif ls and (now - ls).total_seconds() > 120 and v.status == "on_route":
                    # Backup idle check based on last_seen
                    if not v.is_idle:
                        v.is_idle = True
                
                # 3. Offline / Left Unfinished Trip Cleanup (60 seconds offline while on_route)
                if not v.is_online and ls and (now - ls).total_seconds() > 60 and v.status == "on_route":
                    v.status = "inactive"
                    v.is_active = False
                    v.completed_at = now
                    v.progress_percent = 0.0
                    msg = f"Abandoned Trip: {v.vehicle_id} went offline, trip ended automatically."
                    event = Event(vehicle_id=v.vehicle_id, event_type="warning", message=msg)
                    db.add(event)
                    
                    clearance = clearance_service.end_route(v.vehicle_id, v.vehicle_type)
                    await manager.broadcast_vehicle_update({
                        "vehicle_id": v.vehicle_id,
                        "vehicle_type": v.vehicle_type,
                        "status": "inactive",
                        "is_active": False,
                        "clearance_status": "idle",
                        "remaining_junctions": [],
                        "next_junction": None,
                    })
                    await manager.broadcast_clearance_update(clearance)
                    await manager.broadcast_to_admins({
                        "type": "new_event",
                        "data": {
                            "vehicle_id": v.vehicle_id,
                            "event_type": "warning",
                            "message": msg,
                            "timestamp": now.isoformat()
                        }
                    })
            
            # 3. Cleanup Job (Remove inactive vehicles after 5 minutes)
            cleanup_cutoff = now - timedelta(minutes=5)
            expired_vehicles = db.query(Vehicle).filter(
                Vehicle.status == "inactive",
                Vehicle.completed_at < cleanup_cutoff
            ).all()
            for ev in expired_vehicles:
                await manager.broadcast_to_admins({
                    "type": "vehicle_removed",
                    "data": {"vehicle_id": ev.vehicle_id}
                })
                db.delete(ev)
            
            db.commit()
        except Exception as e:
            print(f"Monitoring error: {e}")
        finally:
            db.close()
