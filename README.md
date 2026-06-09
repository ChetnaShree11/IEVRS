# IEVRS - Intelligent Emergency Vehicle Routing System

Real-time emergency vehicle routing, monitored junction clearance, and admin visibility for a demo-first smart traffic system.

## Key Features

- **Driver Console (Mobile-First):**
  - Auto-generated unique vehicle IDs for fast initialization.
  - Start a trip with map-based source and destination selection.
  - View route, ETA, progress, and live map movement using real browser geolocation.
  - Send categorized Assistance Requests (e.g., medical, traffic) with optional notes to the Admin.
  - Respond to Admin location ping requests and confirm location sharing.
- **Admin Dashboard (Command Center):**
  - High-performance, responsive map view of all active fleet vehicles.
  - **Live Driver Profiles:** View targeted telemetry, connection status, and real-time event logs for specific vehicles.
  - **Real-Time Communication:** Ping vehicles, request location updates, and acknowledge emergency alerts.
  - **Dynamic Emergency Alerts:** Clean, animated overlay for incoming emergencies requiring immediate attention.
- **Backend Architecture & Lifecycle Management:**
  - FastAPI-driven REST API and WebSocket events for real-time bidirectional communication.
  - **Automated Lifecycle Management:** Background tasks actively monitor vehicle heartbeats and gracefully purge stale or completed "ghost" trips to maintain dashboard accuracy.
  - Event-driven logging system for all trip status changes and emergencies.
  - OSRM routing integration with straight-line fallback.
- **Modern UI/UX & Theming:**
  - Fully responsive layout optimized for mobile, tablet, and desktop interfaces (collapsible sidebars, bottom-sheet modals).
  - Seamless Dark/Light theme switching system.
  - Standardized, hardware-accelerated animated map markers for intuitive vehicle tracking.

## What is real vs simulated

- **Real:**
  - Vehicle registration, trip creation, state management, and persistence (SQLite).
  - Live geolocation tracking (`navigator.geolocation.watchPosition`).
  - Admin and driver real-time communication through WebSockets.
  - Automated background data cleanup.
- **Simulated:**
  - The fallback "Demo Simulator" UI for generating test traffic, starting trips, and testing the Admin dashboard without physical mobile devices.

## Quick Start

### 1. Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- API: [http://localhost:8000](http://localhost:8000)
- Docs: [http://localhost:8000/docs](http://localhost:8000/docs)

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

- App: [http://localhost:5173](http://localhost:5173)

### 3. Quick Testing (Demo Simulator)

Navigate to the **Demo Simulator** tab in the web interface to quickly generate vehicle traffic, start trips, and test the Admin dashboard without needing to use a physical mobile device for GPS tracking.

## Core Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/vehicles` | Register a vehicle |
| GET | `/api/vehicles` | List vehicles |
| POST | `/api/vehicles/{vehicle_id}/trip` | Start a route |
| POST | `/api/vehicles/{vehicle_id}/location` | Update live position |
| POST | `/api/vehicles/{vehicle_id}/end-trip` | End the trip |
| GET | `/api/events` | Fetch all historical system events |
| POST | `/api/events` | Create a new system event |
| POST | `/api/vehicles/{vehicle_id}/ping` | Send a ping from Admin to Driver |
| POST | `/api/vehicles/{vehicle_id}/request-location` | Request Driver location |
| POST | `/api/vehicles/{vehicle_id}/acknowledge-assistance` | Acknowledge emergency |
| GET | `/api/route` | Fetch a route directly |
| GET | `/api/stats` | Dashboard statistics |
| WS | `/api/ws/vehicle/{vehicle_id}` | Driver WebSocket |
| WS | `/api/ws/admin` | Admin WebSocket |

## Project Structure

- `backend/app/api`: FastAPI endpoints and WebSocket handlers
- `backend/app/services`: routing, detection, tracking, and clearance logic
- `backend/app/models`: SQLite-backed vehicle model
- `frontend/src/pages`: driver and admin pages
- `frontend/src/services`: API clients and WebSocket adapters
- `docs/architecture.md`: flow and module diagrams
