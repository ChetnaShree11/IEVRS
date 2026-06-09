# IEVRS Architecture

## System Flow

```mermaid
flowchart LR
    D[Driver App] -->|Start Trip| B[FastAPI Backend]
    B -->|Route + Clearance Snapshot| D
    D -->|Live Location Updates| B
    S[Sample Clip or Upload] -->|Analyze Detection| B
    B -->|Detection Event| A[Admin Dashboard]
    B -->|Clearance Update| A
    B -->|Vehicle Update| A
    B -->|Location Ack + Clearance State| D
```

## Module View

```mermaid
flowchart TB
    subgraph Frontend
        Driver[Driver Page]
        Admin[Admin Page]
        WS[WebSocket Hook]
        API[REST API Client]
    end

    subgraph Backend
        Routes[API Routes]
        Routing[Routing Service]
        Clearance[Clearance Service]
        Detection[Detection Service]
        Tracking[Connection Manager]
        DB[(SQLite Vehicles)]
    end

    Driver --> API
    Driver --> WS
    Admin --> API
    Admin --> WS

    API --> Routes
    WS --> Tracking
    Routes --> Routing
    Routes --> Clearance
    Routes --> Detection
    Routes --> DB
    Clearance --> Detection
    Tracking --> Admin
    Tracking --> Driver
```

## Notes

- Routing uses OSRM with a fallback straight-line route.
- Route clearance state is stored in memory per active vehicle for demo simplicity.
- Prerecorded CV analysis uses `backend/ml/best.pt` when available and falls back to the deterministic adapter otherwise.
- Uploaded videos are sampled across up to 8 evenly spaced frames before detections are aggregated by emergency-vehicle type.
- Simulated detection is kept as fallback demo support.
