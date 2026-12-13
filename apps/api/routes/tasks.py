from uuid import UUID
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException

from pydantic import (
    BaseModel,
    ConfigDict,
    Field
)

from auth import current_user
from database import admin
from routes.meetings import owned


router = APIRouter()


TASK_COLUMNS = (
    "id,meeting_id,text,owner_name,"
    "due_text,due_at,status,needs_review,"
    "evidence_segment_ids,created_at,"
    "approved_by,evidence_stale,manually_edited,suggested_update,version,"
    "meetings!inner(title,user_id)"
)


class TaskUpdate(BaseModel):

    model_config = ConfigDict(
        extra="forbid"
    )

    text: str | None = Field(
        default=None,
        min_length=1,
        max_length=5000
    )

    owner_name: str | None = Field(
        default=None,
        max_length=200
    )

    due_at: datetime | None = None
    expected_version: int | None = Field(default=None, ge=0)

    status: Literal["open", "done"] | None = None


def format_task(row):

    meeting = row["meetings"]

    return {
        "id": row["id"],
        "meeting_id": row["meeting_id"],
        "meeting_title": meeting["title"],
        "text": row["text"],
        "owner_name": row["owner_name"],
        "due_text": row["due_text"],
        "due_at": row["due_at"],
        "status": row["status"],
        "needs_review": row["needs_review"],
        "evidence_segment_ids": (
            row["evidence_segment_ids"] or []
        ),
        "version": row.get("version", 0),
        "evidence_stale": row.get("evidence_stale", False),
        "suggested_update": row.get("suggested_update"),
        "created_at": row["created_at"]
    }


def owned_task(tid, user):

    rows = (
        admin.table("action_items")
        .select(TASK_COLUMNS)
        .eq("id", str(tid))
        .eq("meetings.user_id", str(user.id))
        .limit(1)
        .execute()
        .data
    )

    if not rows:

        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    return rows[0]


def fetch_tasks(user, meeting_id=None):

    tasks = []

    page_size = 100
    offset = 0

    while True:

        query = (
            admin.table("action_items")
            .select(TASK_COLUMNS)
            .eq(
                "meetings.user_id",
                str(user.id)
            )
        )

        if meeting_id is not None:

            query = query.eq(
                "meeting_id",
                str(meeting_id)
            )

        rows = (
            query
            .order("created_at", desc=True)
            .order("id")
            .range(
                offset,
                offset + page_size - 1
            )
            .execute()
            .data
        )

        tasks.extend(
            format_task(row)
            for row in rows
        )

        if len(rows) < page_size:
            break

        offset += page_size

    return tasks


@router.get("/tasks")
def get_tasks(user=Depends(current_user)):

    return fetch_tasks(user)


@router.get("/meetings/{mid}/tasks")
def get_meeting_tasks(
    mid: UUID,
    user=Depends(current_user)
):

    owned(mid, user)

    return fetch_tasks(
        user,
        meeting_id=mid
    )


@router.patch("/tasks/{tid}")
def update_task(
    tid: UUID,
    body: TaskUpdate,
    user=Depends(current_user)
):

    task = owned_task(tid, user)

    changes = body.model_dump(
        exclude_unset=True
    )

    expected_version = changes.pop("expected_version", None)
    if expected_version is not None and expected_version != task.get("version", 0):
        raise HTTPException(409, "Task or evidence changed. Refresh and review again.")

    if not changes:

        raise HTTPException(
            status_code=422,
            detail="No changes provided"
        )

    updates = {}

    if "text" in changes:

        text = changes["text"]

        if text is None or not text.strip():

            raise HTTPException(
                status_code=422,
                detail="Task text is required"
            )

        text = text.strip()

        if text != task["text"]:
            updates["text"] = text

    if "owner_name" in changes:

        owner_name = changes["owner_name"]

        if owner_name is not None:
            owner_name = owner_name.strip() or None

        if owner_name != task["owner_name"]:

            updates["owner_name"] = owner_name
            updates["owner_user_id"] = None

    if "due_at" in changes:

        due_at = changes["due_at"]

        if due_at is not None:

            if (
                due_at.tzinfo is None
                or due_at.utcoffset() is None
            ):

                raise HTTPException(
                    status_code=422,
                    detail="Deadline must include timezone"
                )

            due_at = due_at.astimezone(
                timezone.utc
            )

        existing_due = task["due_at"]

        if existing_due is not None:

            existing_due = datetime.fromisoformat(
                existing_due.replace("Z", "+00:00")
            )

        if due_at != existing_due:

            updates["due_at"] = (
                due_at.isoformat()
                if due_at is not None
                else None
            )

    content_changed = bool(updates)

    requested_status = changes.get(
        "status",
        task["status"]
    )

    if requested_status is None:

        raise HTTPException(
            status_code=422,
            detail="Status cannot be null"
        )

    if content_changed:

        if changes.get("status") == "done":

            raise HTTPException(
                status_code=409,
                detail=(
                    "Edited tasks must be reviewed "
                    "before completion"
                )
            )

        updates["manually_edited"] = True
        updates["needs_review"] = True
        updates["approved_by"] = None

        requested_status = "open"

    if (
        requested_status == "done"
        and (task["needs_review"] or task.get("evidence_stale"))
    ):

        raise HTTPException(
            status_code=409,
            detail="Approve the task before completion"
        )

    if requested_status != task["status"]:

        updates["status"] = requested_status

    if not updates:

        return format_task(task)

    query = (
        admin.table("action_items")
        .update(updates)
        .eq("id", str(tid))
        .eq("meeting_id", task["meeting_id"])
        .eq("status", task["status"])
        .eq("needs_review", task["needs_review"])
        .eq("text", task["text"])
        .eq("evidence_stale", task.get("evidence_stale", False))
        .eq("version", task.get("version", 0))
    )

    for field in [
        "owner_name",
        "due_at",
        "approved_by"
    ]:

        if task[field] is None:

            query = query.is_(field, "null")

        else:

            query = query.eq(
                field,
                task[field]
            )

    result = query.execute()

    if not result.data:

        raise HTTPException(
            status_code=409,
            detail=(
                "Task changed during update. "
                "Refresh and try again."
            )
        )

    return format_task(
        owned_task(tid, user)
    )


class TaskApproval(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_version: int | None = Field(default=None, ge=0)


@router.post("/tasks/{tid}/approve")
def approve_task(
    tid: UUID,
    body: TaskApproval | None = None,
    user=Depends(current_user)
):

    task = owned_task(tid, user)

    if body and body.expected_version is not None and body.expected_version != task.get("version", 0):
        raise HTTPException(409, "Task or evidence changed. Refresh and review again.")

    if not task["needs_review"] and not task.get("evidence_stale"):

        return format_task(task)

    query = (
        admin.table("action_items")
        .update({
            "needs_review": False,
            "approved_by": str(user.id),
            "evidence_stale": False,
            "suggested_update": None
        })
        .eq("id", str(tid))
        .eq("meeting_id", task["meeting_id"])
        .eq("needs_review", task["needs_review"])
        .eq("status", task["status"])
        .eq("text", task["text"])
        .eq("evidence_stale", task.get("evidence_stale", False))
        .eq("version", task.get("version", 0))
    )

    for field in [
        "owner_name",
        "due_at",
        "approved_by"
    ]:

        if task[field] is None:

            query = query.is_(field, "null")

        else:

            query = query.eq(
                field,
                task[field]
            )

    result = query.execute()

    if not result.data:

        raise HTTPException(
            status_code=409,
            detail=(
                "Task changed during approval. "
                "Refresh and try again."
            )
        )

    return format_task(
        owned_task(tid, user)
    )