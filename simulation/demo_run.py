"""
Simple end-to-end demo runner for IEVRS.

This script:
- registers one ambulance
- starts a trip
- fetches the vehicle clearance state
- triggers prerecorded analysis at the next monitored junction
- pushes a few location updates along the route
"""
import json
import time
import urllib.error
import urllib.request
import uuid


BASE_URL = "http://localhost:8000/api"
VEHICLE_ID = "DEMO-AMB-001"


def request_json(method: str, path: str, payload=None):
    body = None
    headers = {}
    if payload is not None:
        body = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(f"{BASE_URL}{path}", data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return res.status, json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read().decode("utf-8"))


def request_multipart(path: str, fields: dict):
    boundary = f"----IEVRSBoundary{uuid.uuid4().hex}"
    lines = []
    for name, value in fields.items():
        lines.extend([
            f"--{boundary}",
            f'Content-Disposition: form-data; name="{name}"',
            "",
            str(value),
        ])
    lines.append(f"--{boundary}--")
    lines.append("")
    body = "\r\n".join(lines).encode("utf-8")

    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as res:
        return res.status, json.loads(res.read().decode("utf-8"))


def main():
    print("=== IEVRS demo run ===")

    status, response = request_json("POST", "/vehicles", {
        "vehicle_id": VEHICLE_ID,
        "vehicle_type": "ambulance",
        "driver_name": "Demo Driver",
        "driver_phone": "+91 90000 00000",
    })
    print("register:", status, response.get("vehicle_id", response.get("detail", "ok")))

    status, response = request_json("POST", f"/vehicles/{VEHICLE_ID}/trip", {
        "origin_name": "GMC Hospital",
        "origin_lat": 32.7262,
        "origin_lon": 74.8550,
        "dest_name": "SMGS Hospital",
        "dest_lat": 32.7297,
        "dest_lon": 74.8668,
    })
    if status != 200:
        raise SystemExit(f"trip start failed: {status} {response}")

    route = response["route"]
    print("trip started:", response["eta_minutes"], "min")

    status, clearance = request_json("GET", f"/vehicles/{VEHICLE_ID}/clearance")
    if status != 200:
        raise SystemExit(f"clearance fetch failed: {status} {clearance}")

    next_junction = clearance["next_junction"] or {"junction_id": "j005", "junction_name": "Indira Chowk"}
    print("next monitored junction:", next_junction["junction_name"])

    status, analyzed = request_multipart("/detection/analyze", {
        "junction_id": next_junction["junction_id"],
        "sample_name": "ambulance_corridor_demo",
    })
    print("analyze:", status, analyzed["events"][0]["vehicle_type"], analyzed["events"][0]["junction_name"])

    for lat, lon in route["polyline"][:8]:
        request_json("POST", f"/vehicles/{VEHICLE_ID}/location", {
            "lat": lat,
            "lon": lon,
            "speed": 55,
        })
        time.sleep(0.4)

    print("location updates sent:", min(8, len(route["polyline"])))


if __name__ == "__main__":
    main()
