import sys

from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]

sys.path.insert(0, str(ROOT))


from database import get_admin_client

from packages.engine.tasks import (
    prepare_tasks
)


def main():

    admin = get_admin_client()

    print("Starting task backfill...")

    total_inserted = 0
    total_successful = 0
    total_failed = 0
    total_meetings = 0

    page_size = 100
    offset = 0

    while True:

        records = (
            admin.table("meeting_intelligence")
            .select("meeting_id,intelligence")
            .eq("status", "ready")
            .order("meeting_id")
            .range(
                offset,
                offset + page_size - 1
            )
            .execute()
            .data
        )

        if not records:
            break

        total_meetings += len(records)

        for record in records:

            meeting_id = record["meeting_id"]
            intelligence = record["intelligence"]

            print("\nProcessing meeting:", meeting_id)

            try:

                meeting_rows = (
                    admin.table("meetings")
                    .select("id,created_at")
                    .eq("id", meeting_id)
                    .limit(1)
                    .execute()
                    .data
                )

                if not meeting_rows:
                    raise ValueError(
                        "Meeting not found"
                    )

                meeting_at = (
                    meeting_rows[0]["created_at"]
                )

                tasks = prepare_tasks(
                    intelligence,
                    meeting_at
                )

                print(
                    "Extracted tasks:",
                    len(tasks)
                )

                result = admin.rpc(
                    "backfill_meeting_tasks",
                    {
                        "p_meeting_id": meeting_id,
                        "p_intelligence": intelligence,
                        "p_tasks": tasks
                    }
                ).execute()

                if not isinstance(result.data, int):
                    raise RuntimeError(
                        "Invalid backfill response"
                    )

                inserted = result.data

                total_inserted += inserted
                total_successful += 1

                print(
                    "New tasks inserted:",
                    inserted
                )

            except Exception as error:

                total_failed += 1

                print(
                    "Backfill failed:",
                    type(error).__name__
                )

        if len(records) < page_size:
            break

        offset += page_size

    print("\n-----------------------------")
    print("BACKFILL REPORT")
    print("-----------------------------")

    print(
        "Total meetings:",
        total_meetings
    )

    print(
        "Successful meetings:",
        total_successful
    )

    print(
        "Failed meetings:",
        total_failed
    )

    print(
        "New tasks inserted:",
        total_inserted
    )

    print("-----------------------------")

    if total_failed:
        sys.exit(1)


if __name__ == "__main__":

    main()