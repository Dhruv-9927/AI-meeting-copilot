from datetime import datetime
from uuid import UUID

from packages.engine.deadlines import normalize_deadline


def prepare_tasks(
    intelligence: dict,
    meeting_at: str
) -> list[dict]:

    meeting_datetime = datetime.fromisoformat(
        meeting_at.replace("Z", "+00:00")
    )

    if meeting_datetime.tzinfo is None:
        raise ValueError(
            "Meeting timestamp must include timezone"
        )

    extracted_tasks = intelligence.get(
        "action_items", []
    )

    prepared_tasks = []

    for task in extracted_tasks:

        text = task["text"].strip()

        if not text:
            raise ValueError("Empty task description")

        owner_name = task.get("owner_name")

        if owner_name is not None:
            owner_name = owner_name.strip() or None

        due_text = task.get("due_text")

        if due_text is not None:
            due_text = due_text.strip() or None

        due_at = None

        if due_text:

            # Strict "before" deadlines need review.
            # Do not silently interpret them as EOD.

            if not due_text.lower().startswith("before "):

                due_at = normalize_deadline(
                    due_text,
                    meeting_datetime
                )

        evidence_ids = list(
            dict.fromkeys(
                str(UUID(segment_id))
                for segment_id in
                task["evidence_segment_ids"]
            )
        )

        if not evidence_ids:
            raise ValueError(
                "Task has no supporting evidence"
            )

        prepared_tasks.append({
            "text": text,
            "owner_name": owner_name,
            "due_text": due_text,
            "due_at": due_at,
            "status": "open",
            "needs_review": True,
            "evidence_segment_ids": evidence_ids
        })

    return prepared_tasks