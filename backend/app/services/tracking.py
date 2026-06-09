from fastapi import WebSocket
from typing import Dict, Set
import json
from datetime import datetime, timezone


class ConnectionManager:
    """Manages WebSocket connections for vehicles and admin dashboards."""

    def __init__(self):
        self.vehicle_connections: Dict[str, WebSocket] = {}
        self.admin_connections: Set[WebSocket] = set()

    # ── Connect / Disconnect ──────────────────────────────────────────────────

    async def connect_vehicle(self, vehicle_id: str, ws: WebSocket):
        await ws.accept()
        self.vehicle_connections[vehicle_id] = ws

    async def connect_admin(self, ws: WebSocket):
        await ws.accept()
        self.admin_connections.add(ws)

    def disconnect_vehicle(self, vehicle_id: str):
        self.vehicle_connections.pop(vehicle_id, None)

    def disconnect_admin(self, ws: WebSocket):
        self.admin_connections.discard(ws)

    # ── Send helpers ──────────────────────────────────────────────────────────

    def resolve_connected_vehicle_id(self, vehicle_id: str) -> str | None:
        if vehicle_id in self.vehicle_connections:
            return vehicle_id

        requested_parts = vehicle_id.upper().split("-")
        if len(requested_parts) < 2:
            return None

        requested_prefix = "-".join(requested_parts[:2])
        for connected_id in self.vehicle_connections:
            connected_parts = connected_id.upper().split("-")
            if len(connected_parts) >= 2 and "-".join(connected_parts[:2]) == requested_prefix:
                return connected_id

        return None

    async def send_to_vehicle(self, vehicle_id: str, data: dict) -> bool:
        target_id = self.resolve_connected_vehicle_id(vehicle_id)
        if not target_id:
            return False

        ws = self.vehicle_connections.get(target_id)
        if ws:
            try:
                await ws.send_text(json.dumps(data))
                return True
            except Exception:
                self.disconnect_vehicle(target_id)
        return False

    async def broadcast_to_admins(self, data: dict):
        dead: Set[WebSocket] = set()
        for ws in list(self.admin_connections):
            try:
                await ws.send_text(json.dumps(data))
            except Exception:
                dead.add(ws)
        self.admin_connections -= dead

    # ── Typed broadcast helpers ───────────────────────────────────────────────

    async def broadcast_vehicle_update(self, payload: dict):
        await self.broadcast_to_admins({
            "type": "vehicle_update",
            "data": payload,
            "ts": _now(),
        })

    async def broadcast_clearance_update(self, payload: dict):
        await self.broadcast_to_admins({
            "type": "clearance_update",
            "data": payload,
            "ts": _now(),
        })

    @property
    def admin_count(self) -> int:
        return len(self.admin_connections)

    @property
    def vehicle_count(self) -> int:
        return len(self.vehicle_connections)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


manager = ConnectionManager()
