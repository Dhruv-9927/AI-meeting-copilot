import json

from packages.engine.tasks import prepare_tasks


intelligence = {
    "action_items": [
        {
            "text": "Complete backend APIs",
            "owner_name": "Dhruv",
            "due_text": "tomorrow",
            "needs_review": True,
            "evidence_segment_ids": [
                "11111111-1111-4111-8111-111111111111"
            ]
        },
        {
            "text": "Improve dashboard",
            "owner_name": "Vidhu",
            "due_text": None,
            "needs_review": True,
            "evidence_segment_ids": [
                "22222222-2222-4222-8222-222222222222"
            ]
        },
        {
            "text": "Prepare documentation",
            "owner_name": None,
            "due_text": "Monday",
            "needs_review": True,
            "evidence_segment_ids": [
                "33333333-3333-4333-8333-333333333333"
            ]
        },
        {
            "text": "Review deployment",
            "owner_name": None,
            "due_text": "kal tak",
            "needs_review": True,
            "evidence_segment_ids": [
                "44444444-4444-4444-8444-444444444444"
            ]
        }
    ]
}


tasks = prepare_tasks(
    intelligence,
    "2026-12-10T14:30:00+05:30"
)

print(
    json.dumps(
        tasks,
        indent=2,
        ensure_ascii=False
    )
)

assert len(tasks) == 4

assert tasks[0]["owner_name"] == "Dhruv"

assert tasks[0]["due_at"] == (
    "2026-12-11T18:29:59+00:00"
)

assert tasks[1]["due_at"] is None

assert tasks[2]["owner_name"] is None

assert tasks[2]["due_at"] == (
    "2026-12-14T18:29:59+00:00"
)

assert tasks[3]["due_at"] is None

assert all(
    task["needs_review"]
    for task in tasks
)

assert all(
    task["status"] == "open"
    for task in tasks
)

print("\nAll task preparation tests passed.")