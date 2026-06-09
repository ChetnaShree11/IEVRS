@echo off
echo Starting IEVRS Development Environment...

:: Start the backend
echo Starting FastAPI Backend...
start "IEVRS Backend" cmd /k "cd backend && python -m uvicorn app.main:app --reload"

:: Start the frontend
echo Starting React Frontend...
start "IEVRS Frontend" cmd /k "cd frontend && npm run dev"

echo Both servers are starting in separate windows.
