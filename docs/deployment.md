# IEVRS Deployment Preparation

This repository is prepared for a split deployment:

- Frontend: Vercel, project root `frontend`
- Backend: Render or Railway, service root `backend`
- Backend public API base path: `/api`
- Backend WebSocket paths: `/api/ws/admin` and `/api/ws/vehicle/{vehicle_id}`

No secrets should be committed. Use provider dashboards or CLIs for real environment values.

## Frontend on Vercel

Project settings:

- Root Directory: `frontend`
- Framework Preset: Vite
- Install Command: `npm ci`
- Build Command: `npm run build`
- Output Directory: `dist`

Required Vercel environment variables for Production and Preview:

```text
VITE_API_BASE_URL=https://<backend-host>/api
VITE_WS_BASE_URL=wss://<backend-host>/api
```

Do not set either variable to `localhost`, `127.0.0.1`, or `0.0.0.0` in Vercel.

Local validation:

```powershell
cd frontend
npm ci
$env:VITE_API_BASE_URL="https://backend.example.com/api"
$env:VITE_WS_BASE_URL="wss://backend.example.com/api"
npm run build
Remove-Item Env:\VITE_API_BASE_URL
Remove-Item Env:\VITE_WS_BASE_URL
```

Optional Vercel CLI validation without publishing:

```bash
cd frontend
vercel link
vercel env pull .env.local --yes
vercel build --prod
```

Deploy only after the backend is live and the two Vercel variables point to it:

```bash
cd frontend
vercel deploy
vercel deploy --prod
```

## Backend on Render

The repository root contains `render.yaml`. It defines:

- A Python web service rooted at `backend`
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check path: `/health`
- A managed Postgres database wired into `DATABASE_URL`

Before syncing the Blueprint, set `CORS_ORIGINS` to the Vercel frontend origin:

```text
CORS_ORIGINS=https://<frontend-project>.vercel.app
CORS_ORIGIN_REGEX=https://.*\.vercel\.app
```

Manual Render settings, if not using the Blueprint:

```text
Root Directory: backend
Build Command: pip install -r requirements.txt
Start Command: uvicorn app.main:app --host 0.0.0.0 --port $PORT
Health Check Path: /health
```

Required backend env vars:

```text
ENVIRONMENT=production
OSRM_BASE_URL=https://router.project-osrm.org
DATABASE_URL=<Render Postgres connection string>
CORS_ORIGINS=https://<frontend-project>.vercel.app
CORS_ORIGIN_REGEX=https://.*\.vercel\.app
```

## Backend on Railway

Use `backend/railway.json` as the Railway config-as-code file.

Railway service settings:

```text
Root Directory: /backend
Config File Path: /backend/railway.json
Healthcheck Path: /health
```

Required Railway variables:

```text
ENVIRONMENT=production
OSRM_BASE_URL=https://router.project-osrm.org
DATABASE_URL=<Railway Postgres DATABASE_URL>
CORS_ORIGINS=https://<frontend-project>.vercel.app
CORS_ORIGIN_REGEX=https://.*\.vercel\.app
```

Railway CLI preparation, without deploying from this workspace:

```bash
railway login
railway link
railway variables --set "ENVIRONMENT=production"
railway variables --set "OSRM_BASE_URL=https://router.project-osrm.org"
railway variables --set "CORS_ORIGINS=https://<frontend-project>.vercel.app"
railway variables --set "CORS_ORIGIN_REGEX=https://.*\\.vercel\\.app"
```

Set `DATABASE_URL` from the Railway Postgres plugin/service variable in the dashboard.

## Backend Local Validation

```bash
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m unittest discover tests
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Health check:

```bash
curl http://localhost:8000/health
```

## Deployment Order

1. Deploy backend first to Render or Railway.
2. Confirm `https://<backend-host>/health` returns `{"status":"healthy"}`.
3. Confirm `https://<backend-host>/api/stats` returns JSON.
4. Configure Vercel env vars with backend HTTP and WSS URLs.
5. Run `vercel build --prod` from `frontend`.
6. Deploy a Vercel preview.
7. Test Admin and Driver pages, including WebSocket connection status.
8. Promote or deploy production only after preview validation.

## Production Checklist

- `frontend/package-lock.json` is committed.
- Vercel root directory is `frontend`.
- Vercel build uses `npm ci`.
- Vercel `VITE_API_BASE_URL` is absolute and ends with `/api`.
- Vercel `VITE_WS_BASE_URL` uses `wss://` and ends with `/api`.
- Backend listens on `$PORT`.
- Backend has `ENVIRONMENT=production`.
- Backend `DATABASE_URL` is persistent Postgres, not local SQLite.
- Backend `CORS_ORIGINS` contains the Vercel production origin.
- Backend `/health` passes.
- Browser console has no CORS, mixed-content, or WebSocket errors.
- No `.env`, `.env.local`, or provider secrets are committed.
