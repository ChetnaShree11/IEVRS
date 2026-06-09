"""
Vehicle Movement Simulator
---------------------------
Registers test vehicles and simulates their movement along OSRM routes.
Also periodically fires CV detection events via the API.

Usage:
    python simulation/vehicle_simulator.py

Requirements:
    pip install requests
"""
import time
import random
import math
import requests
import threading
from datetime import datetime

BASE_URL  = "http://localhost:8000/api"
INTERVAL  = 1.5   # seconds between location updates
DET_EVERY = 10    # trigger detection every N updates

# ── Sample test vehicles ─────────────────────────────────────────────────────
VEHICLES = [
    {
        "vehicle_id":   "AMB-001",
        "vehicle_type": "ambulance",
        "driver_name":  "Rajesh Kumar",
        "driver_phone": "+91 98765 43210",
        "origin":   {"lat": 32.7262, "lon": 74.8550, "name": "GMC Hospital"},
        "dest":     {"lat": 32.7297, "lon": 74.8668, "name": "SMGS Hospital"},
    },
    {
        "vehicle_id":   "FIRE-001",
        "vehicle_type": "fire_truck",
        "driver_name":  "Suresh Patil",
        "driver_phone": "+91 91234 56789",
        "origin":   {"lat": 32.7126, "lon": 74.8624, "name": "Fire Station Gandhi Nagar"},
        "dest":     {"lat": 32.7011, "lon": 74.9317, "name": "ASCOMS Hospital"},
    },
    {
        "vehicle_id":   "POL-001",
        "vehicle_type": "police",
        "driver_name":  "Priya Singh",
        "driver_phone": "+91 70000 11111",
        "origin":   {"lat": 32.7045, "lon": 74.8580, "name": "Police Station Gandhi Nagar"},
        "dest":     {"lat": 32.7380, "lon": 74.8720, "name": "Panjtirthi Police Station"},
    },
]


def log(msg: str):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")


def register_and_run(vehicle: dict):
    vid = vehicle["vehicle_id"]

    # Register
    try:
        r = requests.post(f"{BASE_URL}/vehicles", json={
            "vehicle_id":   vehicle["vehicle_id"],
            "vehicle_type": vehicle["vehicle_type"],
            "driver_name":  vehicle["driver_name"],
            "driver_phone": vehicle["driver_phone"],
        }, timeout=5)
        if r.status_code == 200:
            log(f"✅  Registered {vid}")
        elif r.status_code == 400:
            log(f"ℹ️  {vid} already registered")
        else:
            log(f"⚠️  Register failed {vid}: {r.text}")
    except Exception as e:
        log(f"❌  Cannot reach backend: {e}")
        return

    # Start trip → get route
    try:
        o, d = vehicle["origin"], vehicle["dest"]
        r = requests.post(f"{BASE_URL}/vehicles/{vid}/trip", json={
            "origin_name": o["name"], "origin_lat": o["lat"], "origin_lon": o["lon"],
            "dest_name":   d["name"], "dest_lat":   d["lat"], "dest_lon":   d["lon"],
        }, timeout=10)
        if r.status_code == 200:
            route = r.json().get("route", {})
            polyline = route.get("polyline", [])
            log(f"🚀  {vid} trip started — {len(polyline)} waypoints, {route.get('distance_km')} km")
        else:
            log(f"⚠️  Trip failed for {vid}: {r.text}")
            return
    except Exception as e:
        log(f"❌  Trip start error for {vid}: {e}")
        return

    # Move along polyline
    step = 0
    for idx, (lat, lon) in enumerate(polyline):
        try:
            requests.post(f"{BASE_URL}/vehicles/{vid}/location", json={
                "lat": lat, "lon": lon, "speed": random.uniform(45, 70),
            }, timeout=5)
            step += 1
            if step % 5 == 0:
                pct = round(idx / len(polyline) * 100, 1)
                log(f"📍 {vid}  {pct}%  ({lat:.4f}, {lon:.4f})")

            # Periodically trigger a detection
            if step % DET_EVERY == 0:
                try:
                    requests.post(f"{BASE_URL}/detection/simulate", timeout=5)
                    log(f"📷 Detection event simulated")
                except Exception:
                    pass

            time.sleep(INTERVAL)
        except Exception as e:
            log(f"⚠️  Location update failed for {vid}: {e}")
            time.sleep(INTERVAL)

    # End trip
    try:
        requests.post(f"{BASE_URL}/vehicles/{vid}/end-trip", timeout=5)
        log(f"🏁  {vid} arrived at {vehicle['dest']['name']}")
    except Exception:
        pass


def main():
    log("=" * 55)
    log("  IEVRS Vehicle Simulator")
    log("  Simulates 3 emergency vehicles along Jammu routes")
    log("=" * 55)

    threads = []
    for i, v in enumerate(VEHICLES):
        t = threading.Thread(target=register_and_run, args=(v,), daemon=True)
        threads.append(t)
        t.start()
        time.sleep(2)   # stagger starts

    for t in threads:
        t.join()

    log("✅  Simulation complete.")


if __name__ == "__main__":
    main()
