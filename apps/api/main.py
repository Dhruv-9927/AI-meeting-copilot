import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from database import supabase

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from routes.meetings import router as meetings_router
from routes.intelligence import router as intelligence_router
from routes.tasks import router as tasks_router
from routes.workspace import router as workspace_router
from routes.live import router as live_router


app = FastAPI(
    title="AI Meeting Copilot API",
    version="0.1.0"
)


# CORS configuration

allowed_origins = [
    "http://localhost:3000"
]

frontend_url = os.getenv("FRONTEND_URL")

if frontend_url:
    allowed_origins.append(
        frontend_url.rstrip("/")
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Home endpoint

@app.get("/")
def home():

    return {
        "message": "AI Meeting Copilot API is running"
    }


# Backend health check

@app.get("/health")
def health():

    return {
        "status": "healthy"
    }


# Database health check

@app.get("/health/database")
def database_health():

    try:

        supabase.table("meetings").select(
            "id"
        ).limit(1).execute()

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:

        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )


# Register API routers

app.include_router(meetings_router)

app.include_router(intelligence_router)

app.include_router(tasks_router)
app.include_router(workspace_router)
app.include_router(live_router)
