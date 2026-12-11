import sys
import time
import argparse

from pathlib import Path
from datetime import datetime, timezone


ROOT = Path(__file__).resolve().parents[2]

sys.path.insert(0, str(ROOT))


from database import get_admin_client

from packages.engine.intelligence import (
    generate_intelligence
)

from packages.engine.tasks import (
    prepare_tasks
)


def process_next_intelligence(admin):

    response = admin.rpc(
        "claim_intelligence",
        {}
    ).execute()

    jobs = response.data

    if not jobs:
        return False

    job = jobs[0]

    meeting_id = job["meeting_id"]
    attempt = job["attempts"]

    print(
        "Intelligence job claimed:",
        meeting_id
    )

    try:

        meeting_rows = (
            admin.table("meetings")
            .select("id,created_at,meeting_at,status")
            .eq("id", meeting_id)
            .limit(1)
            .execute()
            .data
        )

        if not meeting_rows:
            raise ValueError(
                "Meeting not found"
            )

        meeting = meeting_rows[0]

        if meeting["status"] != "ready":
            raise ValueError(
                "Meeting transcript is not ready"
            )

        meeting_at = meeting.get("meeting_at") or meeting["created_at"]

        segments = (
            admin.table("segments")
            .select(
                "id,start_ms,end_ms,"
                "text,speaker_label"
            )
            .eq("meeting_id", meeting_id)
            .order("start_ms")
            .limit(1001)
            .execute()
            .data
        )

        if not segments:
            raise ValueError(
                "Transcript unavailable"
            )

        if len(segments) >= 1000:
            raise ValueError(
                "Transcript requires pagination"
            )

        print(
            "Transcript segments loaded:",
            len(segments)
        )

        print(
            "Generating meeting intelligence..."
        )

        intelligence = generate_intelligence(
            segments
        )

        print(
            "Preparing extracted action items..."
        )

        tasks = prepare_tasks(
            intelligence,
            meeting_at
        )

        print(
            "Action items prepared:",
            len(tasks)
        )

        print(
            "Saving intelligence and tasks..."
        )

        result = admin.rpc(
            "complete_intelligence",
            {
                "p_meeting_id": meeting_id,
                "p_attempt": attempt,
                "p_intelligence": intelligence,
                "p_tasks": tasks
            }
        ).execute()

        if result.data is not True:
            raise RuntimeError(
                "Intelligence completion rejected"
            )

        print(
            "Intelligence completed:",
            meeting_id
        )

        print(
            "Action items processed:",
            len(tasks)
        )

    except Exception as error:

        safe_error = (
            "Intelligence failed: "
            + type(error).__name__
        )

        print(safe_error)

        try:

            failure = (
                admin.table("meeting_intelligence")
                .update({
                    "status": "failed",
                    "intelligence": None,
                    "error": safe_error,
                    "updated_at": datetime.now(
                        timezone.utc
                    ).isoformat()
                })
                .eq("meeting_id", meeting_id)
                .eq("status", "processing")
                .eq("attempts", attempt)
                .execute()
            )

            if not failure.data:
                print(
                    "Failure update rejected"
                )

        except Exception:

            print(
                "Could not update intelligence job"
            )

    return True


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--once",
        action="store_true",
        help="Process at most one intelligence job"
    )

    args = parser.parse_args()

    admin = get_admin_client()

    print(
        "AI Meeting Intelligence Worker started"
    )

    try:

        while True:

            try:

                processed = (
                    process_next_intelligence(admin)
                )

                if args.once:

                    if not processed:
                        print(
                            "No pending intelligence jobs"
                        )

                    break

                if not processed:
                    time.sleep(5)

            except Exception as error:

                print(
                    "Worker error:",
                    type(error).__name__
                )

                if args.once:
                    raise

                time.sleep(5)

    except KeyboardInterrupt:

        print(
            "Intelligence worker stopped"
        )


if __name__ == "__main__":

    main()
