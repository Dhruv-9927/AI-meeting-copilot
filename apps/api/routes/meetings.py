from uuid import UUID, uuid4, uuid5
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from auth import current_user
from database import admin


router = APIRouter()
BUCKET = "meeting-audio"


class MeetingInput(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    extension: Literal["mp3", "wav", "m4a", "webm", "mp4"]
    consent: Literal[True]
    meeting_at: datetime | None = None
    capture_id: UUID | None = None

    @field_validator('meeting_at')
    @classmethod
    def aware(cls, value):
        if value is not None and value.tzinfo is None:
            raise ValueError('Meeting time must include timezone')
        return value


def owned(mid, user):
    rows = admin.table("meetings").select("*").eq(
        "id", str(mid)
    ).eq(
        "user_id", str(user.id)
    ).execute().data

    if not rows:
        raise HTTPException(404, "Meeting not found")

    return rows[0]


@router.get("/auth/me")
def me(user=Depends(current_user)):
    return {"id": str(user.id)}


@router.post("/meetings", status_code=201)
def create(body: MeetingInput, user=Depends(current_user)):
    title = body.title.strip()

    if not title:
        raise HTTPException(422, "Title required")

    if body.capture_id is not None:
        if body.extension != "webm":
            raise HTTPException(422, "Expected WebM for an extension capture")
        mid = str(uuid5(UUID(str(user.id)), "extension/" + str(body.capture_id)))
        prior = admin.table("meetings").select("*").eq("user_id", str(user.id)).eq("id", mid).limit(1).execute().data
        if prior:
            return prior[0]
    else:
        mid = str(uuid4())

    path = f"{user.id}/{mid}/recording.{body.extension}"

    row = {
        "id": mid,
        "user_id": str(user.id),
        "title": title,
        "status": "recording",
        "audio_path": path,
        "consent_at": datetime.now(timezone.utc).isoformat()
    }
    row['meeting_at'] = (body.meeting_at or datetime.now(timezone.utc)).isoformat()

    admin.table("meetings").insert(row).execute()

    return row


@router.get("/meetings")
def meetings(user=Depends(current_user)):
    rows, offset = [], 0
    while True:
        page = admin.table("meetings").select("*").eq("user_id", str(user.id)).order("created_at", desc=True).order("id").range(offset, offset + 499).execute().data
        rows.extend(page)
        if len(page) < 500:
            return rows
        offset += 500



@router.get("/meetings/{mid}")
def detail(mid: UUID, user=Depends(current_user)):
    return owned(mid, user)


@router.post("/meetings/{mid}/process")
def process(mid: UUID, user=Depends(current_user)):
    row = owned(mid, user)

    path = row["audio_path"]

    if not path:
        raise HTTPException(409, "Recording path missing")

    folder, filename = path.rsplit("/", 1)

    files = admin.storage.from_(BUCKET).list(folder)

    file = next(
        (f for f in files if f["name"] == filename),
        None
    )

    if not file:
        raise HTTPException(409, "Upload recording first")

    size = (file.get("metadata") or {}).get("size", 0)

    if not 0 < size <= 25 * 1024 * 1024:
        raise HTTPException(422, "Invalid recording size")

    # Atomically update meeting status and create job
    result = admin.rpc(
        "queue_meeting",
        {
            "p_meeting_id": str(mid),
            "p_user_id": str(user.id)
        }
    ).execute()

    if result.data is not True:
        raise HTTPException(
            409, "Meeting cannot be queued"
        )

    return {"queued": True}


@router.get("/meetings/{mid}/segments")
def segments(mid: UUID, user=Depends(current_user)):
    owned(mid, user)
    from routes.workspace import all_segments
    return all_segments(mid)
