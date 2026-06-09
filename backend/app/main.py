import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.config import settings
from app.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    from app.api.routes import monitor_vehicles
    task = asyncio.create_task(monitor_vehicles())
    yield
    task.cancel()


app = FastAPI(
    title="IVERS (Intelligent Emergency Vehicle Routing System)",
    description="Real-time emergency vehicle detection, routing & monitoring API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.get("/", tags=["health"])
async def root():
    return {"service": "IEVRS (Intelligent Emergency Vehicle Routing System) API", "version": "1.0.0", "status": "running"}


@app.get("/health", tags=["health"])
async def health():
    return {"status": "healthy"}
if __name__ == "__main__":
    import os
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=int(os.getenv("PORT", "8000")),
        reload=not settings.is_production,
    )
