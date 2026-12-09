from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException
)

from auth import current_user
from database import admin
from routes.meetings import owned


router = APIRouter()


@router.get("/meetings/{mid}/intelligence")
def get_intelligence(
    mid: UUID,
    user=Depends(current_user)
):

    owned(mid, user)

    rows = (
        admin.table("meeting_intelligence")
        .select("status,intelligence")
        .eq("meeting_id", str(mid))
        .execute()
        .data
    )

    if not rows:
        return {
            "status": "pending",
            "intelligence": None
        }

    return {
        "status": rows[0]["status"],
        "intelligence": rows[0]["intelligence"]
    }


@router.post(
    "/meetings/{mid}/intelligence",
    status_code=202
)
def request_intelligence(
    mid: UUID,
    user=Depends(current_user)
):

    meeting = owned(mid, user)

    if meeting["status"] != "ready":
        raise HTTPException(
            status_code=409,
            detail="Transcript is not ready"
        )

    result = admin.rpc(
        "queue_intelligence",
        {
            "p_meeting_id": str(mid),
            "p_user_id": str(user.id)
        }
    ).execute()

    if result.data is not True:
        raise HTTPException(
            status_code=409,
            detail=(
                "Intelligence cannot be queued. "
                "Retry limit may have been reached."
            )
        )

    return {
        "queued": True
    }