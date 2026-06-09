import urllib.request
import json
import urllib.error

out = {}

try:
    req1 = urllib.request.Request("http://localhost:8000/api/vehicles", 
        data=json.dumps({"vehicle_id": "TEST-006", "vehicle_type": "police", "driver_name": "Rajesh", "driver_phone": "123"}).encode('utf-8'),
        headers={'Content-Type': 'application/json'})
    res1 = urllib.request.urlopen(req1)
    out["reg"] = {"status": res1.status, "body": res1.read().decode()}
except urllib.error.HTTPError as e:
    out["reg"] = {"status": e.code, "body": e.read().decode()}

try:
    req2 = urllib.request.Request("http://localhost:8000/api/vehicles/TEST-006/trip", 
        data=json.dumps({
            "origin_name": "Police Station Gandhi Nagar", "origin_lat": 32.7045, "origin_lon": 74.8580,
            "dest_name": "SMGS Hospital", "dest_lat": 32.7297, "dest_lon": 74.8668
        }).encode('utf-8'),
        headers={'Content-Type': 'application/json'})
    res2 = urllib.request.urlopen(req2)
    out["trip"] = {"status": res2.status, "body": json.loads(res2.read().decode())}
except urllib.error.HTTPError as e:
    out["trip"] = {"status": e.code, "body": e.read().decode()}

with open("response_gandhi.json", "w", encoding="utf-8") as f:
    json.dump(out, f, indent=2)
