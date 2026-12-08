import os
from database import supabase
from fastapi import HTTPException
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes.meetings import router

app = FastAPI(
    title="AI Meeting Copilot API",
    version="0.1.0"
)

allowed_origins = ["http://localhost:3000"]

frontend_url = os.getenv("FRONTEND_URL")

if frontend_url:
    allowed_origins.append(frontend_url.rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "AI Meeting Copilot API is running"}


@app.get("/health")
def health():
    return {"status": "healthy"}

@app.get("/health/database")
def database_health():
    try:
        supabase.table("meetings").select("id").limit(1).execute()

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )
    from routes.meetings import router

app.include_router(router)