from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from app.schemas.vehicle import ClearanceResponse, JunctionSummary
from app.services.junctions import JUNCTIONS
from app.services.routing import haversine


ROUTE_SNAP_KM = 0.25
PASS_RADIUS_KM = 0.15
CLEARANCE_LOOKAHEAD = 3


@dataclass
class PlannedJunction:
    junction_id: str
    junction_name: str
    lat: float
    lon: float
    route_order: int
    route_index: int
    snap_distance_m: float

    def to_summary(self) -> JunctionSummary:
        return JunctionSummary(
            junction_id=self.junction_id,
            junction_name=self.junction_name,
            lat=self.lat,
            lon=self.lon,
            route_order=self.route_order,
            route_index=self.route_index,
            snap_distance_m=round(self.snap_distance_m, 1),
        )


@dataclass
class VehicleRouteState:
    vehicle_id: str
    vehicle_type: str
    route_polyline: List[List[float]]
    cumulative_km: List[float]
    planned_junctions: List[PlannedJunction]
    current_route_index: int = 0
    passed_junction_ids: set[str] = field(default_factory=set)
    clearance_status: str = "monitoring_route"
    clearance_junction_ids: List[str] = field(default_factory=list)

    def remaining_junctions(self) -> List[PlannedJunction]:
        return [j for j in self.planned_junctions if j.junction_id not in self.passed_junction_ids]


class ClearanceService:
    def __init__(self):
        self._active_routes: Dict[str, VehicleRouteState] = {}

    def start_route(self, vehicle_id: str, vehicle_type: str, route_polyline: List[List[float]]) -> dict:
        planned = self._map_route_to_junctions(route_polyline)
        state = VehicleRouteState(
            vehicle_id=vehicle_id,
            vehicle_type=vehicle_type,
            route_polyline=route_polyline,
            cumulative_km=self._cumulative_distances(route_polyline),
            planned_junctions=planned,
        )
        self._active_routes[vehicle_id] = state
        return self._snapshot(state)

    def end_route(self, vehicle_id: str, vehicle_type: Optional[str] = None) -> dict:
        state = self._active_routes.pop(vehicle_id, None)
        return self._empty_snapshot(vehicle_id, vehicle_type or (state.vehicle_type if state else None))

    def get_clearance(self, vehicle_id: str, vehicle_type: Optional[str] = None) -> dict:
        state = self._active_routes.get(vehicle_id)
        if not state:
            return self._empty_snapshot(vehicle_id, vehicle_type)
        return self._snapshot(state)

    def update_position(self, vehicle_id: str, lat: float, lon: float) -> Tuple[Optional[dict], bool]:
        state = self._active_routes.get(vehicle_id)
        if not state:
            return None, False

        prev_remaining = [j.junction_id for j in state.remaining_junctions()]
        prev_status = state.clearance_status
        prev_clearance = list(state.clearance_junction_ids)

        state.current_route_index = self._find_nearest_route_index(state.route_polyline, lat, lon)

        for junction in state.remaining_junctions():
            if haversine(lat, lon, junction.lat, junction.lon) <= PASS_RADIUS_KM:
                state.passed_junction_ids.add(junction.junction_id)

        current_remaining = [j.junction_id for j in state.remaining_junctions()]

        if state.clearance_junction_ids:
            state.clearance_junction_ids = [
                junction_id for junction_id in state.clearance_junction_ids
                if junction_id in current_remaining
            ]
            if not state.clearance_junction_ids:
                state.clearance_status = "monitoring_route" if current_remaining else "idle"

        snapshot = self._snapshot(state)
        changed = (
            prev_remaining != current_remaining
            or prev_status != state.clearance_status
            or prev_clearance != state.clearance_junction_ids
        )
        return snapshot, changed

    def _snapshot(self, state: VehicleRouteState) -> dict:
        planned = [junction.to_summary() for junction in state.planned_junctions]
        remaining = [junction.to_summary() for junction in state.remaining_junctions()]
        summary_by_id = {junction.junction_id: junction for junction in planned}
        clearance = [
            summary_by_id[junction_id]
            for junction_id in state.clearance_junction_ids
            if junction_id in summary_by_id
        ]

        next_junction = remaining[0] if remaining else None
        status = state.clearance_status
        if not state.route_polyline:
            status = "idle"
        elif not remaining and status != "active":
            status = "idle"

        return ClearanceResponse(
            vehicle_id=state.vehicle_id,
            vehicle_type=state.vehicle_type,
            route_polyline=state.route_polyline,
            planned_junctions=planned,
            remaining_junctions=remaining,
            next_junction=next_junction,
            clearance_status=status,
            clearance_junctions=clearance,
            clearance_junction_ids=list(state.clearance_junction_ids),
        ).model_dump()

    @staticmethod
    def _empty_snapshot(vehicle_id: str, vehicle_type: Optional[str] = None) -> dict:
        return ClearanceResponse(vehicle_id=vehicle_id, vehicle_type=vehicle_type).model_dump()

    def _map_route_to_junctions(self, route_polyline: List[List[float]]) -> List[PlannedJunction]:
        if not route_polyline:
            return []

        mapped: List[PlannedJunction] = []
        for junction in JUNCTIONS:
            best_distance_km = None
            best_index = 0
            for idx, (lat, lon) in enumerate(route_polyline):
                distance_km = haversine(lat, lon, junction["lat"], junction["lon"])
                if best_distance_km is None or distance_km < best_distance_km:
                    best_distance_km = distance_km
                    best_index = idx

            if best_distance_km is not None and best_distance_km <= ROUTE_SNAP_KM:
                mapped.append(
                    PlannedJunction(
                        junction_id=junction["id"],
                        junction_name=junction["name"],
                        lat=junction["lat"],
                        lon=junction["lon"],
                        route_order=0,
                        route_index=best_index,
                        snap_distance_m=best_distance_km * 1000,
                    )
                )

        mapped.sort(key=lambda junction: junction.route_index)
        for order, junction in enumerate(mapped, start=1):
            junction.route_order = order
        return mapped

    @staticmethod
    def _find_nearest_route_index(route_polyline: List[List[float]], lat: float, lon: float) -> int:
        if not route_polyline:
            return 0

        best_index = 0
        best_distance_km = None
        for idx, (point_lat, point_lon) in enumerate(route_polyline):
            distance_km = haversine(lat, lon, point_lat, point_lon)
            if best_distance_km is None or distance_km < best_distance_km:
                best_distance_km = distance_km
                best_index = idx
        return best_index

    @staticmethod
    def _cumulative_distances(route_polyline: List[List[float]]) -> List[float]:
        if not route_polyline:
            return [0.0]

        cumulative = [0.0]
        for idx in range(1, len(route_polyline)):
            prev_lat, prev_lon = route_polyline[idx - 1]
            lat, lon = route_polyline[idx]
            cumulative.append(cumulative[-1] + haversine(prev_lat, prev_lon, lat, lon))
        return cumulative

    @staticmethod
    def _remaining_distance_to_junction_km(state: VehicleRouteState, junction_id: str) -> float:
        target = next(
            (junction for junction in state.remaining_junctions() if junction.junction_id == junction_id),
            None,
        )
        if not target:
            return float("inf")

        current_idx = min(state.current_route_index, len(state.cumulative_km) - 1)
        target_idx = min(target.route_index, len(state.cumulative_km) - 1)
        if target_idx <= current_idx:
            return 0.0
        return max(0.0, state.cumulative_km[target_idx] - state.cumulative_km[current_idx])


clearance_service = ClearanceService()
