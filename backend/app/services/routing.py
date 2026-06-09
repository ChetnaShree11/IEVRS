import httpx
import math
from typing import Optional, Dict, Any, List
from app.config import settings


async def get_route(
    origin_lat: float, origin_lon: float,
    dest_lat: float, dest_lon: float
) -> Dict[str, Any]:
    """Fetch driving route from OSRM public API."""
    url = (
        f"{settings.OSRM_BASE_URL}/route/v1/driving/"
        f"{origin_lon},{origin_lat};{dest_lon},{dest_lat}"
    )
    params = {
        "overview": "full",
        "geometries": "geojson",
        "steps": "true",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()

        if data.get("code") == "Ok" and data.get("routes"):
            route = data["routes"][0]
            coords = route["geometry"]["coordinates"]
            polyline = [[c[1], c[0]] for c in coords]  # [lon,lat] -> [lat,lon]

            return {
                "polyline": polyline,
                "distance_km": round(route["distance"] / 1000, 2),
                "duration_minutes": round(route["duration"] / 60, 1),
                "steps": _parse_steps(route.get("legs", [])),
                "source": "osrm",
            }
    except Exception as e:
        print(f"[OSRM] Error: {e} — falling back to straight-line route")

    return _fallback_route(origin_lat, origin_lon, dest_lat, dest_lon)


def _parse_steps(legs: List) -> List[Dict]:
    steps = []
    for leg in legs:
        for step in leg.get("steps", []):
            maneuver = step.get("maneuver", {})
            steps.append({
                "instruction": _format_instruction(maneuver),
                "distance_km": round(step.get("distance", 0) / 1000, 2),
                "duration_min": round(step.get("duration", 0) / 60, 1),
            })
    return steps[:12]


def _format_instruction(m: Dict) -> str:
    t = m.get("type", "")
    mod = m.get("modifier", "")
    mapping = {
        "depart": "Depart",
        "arrive": "Arrive at destination",
        "turn": f"Turn {mod}",
        "new name": f"Continue {mod}",
        "merge": f"Merge {mod}",
        "on ramp": f"Take ramp {mod}",
        "off ramp": f"Exit ramp {mod}",
        "fork": f"Take fork {mod}",
        "roundabout": "Enter roundabout",
        "rotary": "Enter rotary",
    }
    return mapping.get(t, f"{t.capitalize()} {mod}".strip())


def _fallback_route(
    o_lat: float, o_lon: float,
    d_lat: float, d_lon: float
) -> Dict:
    """Straight-line interpolated route when OSRM unavailable."""
    n = 20
    polyline = [
        [o_lat + i / n * (d_lat - o_lat), o_lon + i / n * (d_lon - o_lon)]
        for i in range(n + 1)
    ]
    dist = haversine(o_lat, o_lon, d_lat, d_lon)
    return {
        "polyline": polyline,
        "distance_km": round(dist, 2),
        "duration_minutes": round(dist / 60 * 60, 1),
        "steps": [{"instruction": "Head towards destination", "distance_km": round(dist, 2), "duration_min": round(dist, 1)}],
        "source": "fallback",
    }


def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return great-circle distance in km."""
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
