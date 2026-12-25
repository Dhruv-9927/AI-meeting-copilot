import sys
import time
import argparse

from pathlib import Path
from datetime import datetime, timezone


ROOT = Path(__file__).resolve().parents[2]

sys.path.insert(0, str(ROOT))


from database import get_admin_client
from lease import Lease
from packages.engine.provider import failure_category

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
    token = job["lease_token"]

    print(
        "Intelligence job claimed:",
        meeting_id
    )

    lease = Lease(admin, "intelligence", meeting_id, token)
    lease.__enter__()
    try:

        meeting_rows = (
            admin.table("meetings")
            .select("id,created_at,meeting_at,status,user_id")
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
                "text,speaker_label,timestamp_verified,sequence_index"
            )
            .eq("meeting_id", meeting_id)
            .order("sequence_index").order("id")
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

        from packages.engine.bridge import meeting_scope
        with meeting_scope(meeting.get("user_id")):
            intelligence = generate_intelligence(segments)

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

        lease.require_current()
        result = admin.rpc(
            "complete_intelligence_v2",
            {
                "p_meeting_id": meeting_id,
                "p_token": token,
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

            failure = admin.rpc('fail_work', {'p_kind': 'intelligence', 'p_id': meeting_id,
                'p_token': token, 'p_category': failure_category(error)}).execute()

            if not failure.data:
                print(
                    "Failure update rejected"
                )

        except Exception:

            print(
                "Could not update intelligence job"
            )

    finally:
        lease.__exit__()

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
