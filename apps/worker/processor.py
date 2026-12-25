import sys
import tempfile

from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]

sys.path.insert(0, str(ROOT))

from packages.engine.transcription import transcribe_audio
from packages.engine.provider import failure_category
from lease import Lease


BUCKET = "meeting-audio"


def process_next_job(admin):

    # Step 1: Claim a pending job

    result = admin.rpc("claim_job", {}).execute()

    jobs = result.data

    if not jobs:

        return False

    job = jobs[0]

    job_id = job["id"]

    meeting_id = job["meeting_id"]

    print("Job claimed:", job_id)

    lease = Lease(admin, "transcription", job_id, job["lease_token"])
    lease.__enter__()
    try:

        # Step 2: Find the meeting

        response = (
            admin.table("meetings")
            .select("id,audio_path,user_id")
            .eq("id", meeting_id)
            .single()
            .execute()
        )

        meeting = response.data

        audio_path = meeting["audio_path"]

        if not audio_path:

            raise ValueError("Missing audio path")

        # Step 3: Download the recording

        audio_bytes = (
            admin.storage
            .from_(BUCKET)
            .download(audio_path)
        )

        print("Audio downloaded")

        extension = Path(audio_path).suffix.lower()

        if extension not in {
            ".mp3", ".wav", ".m4a", ".webm", ".mp4"
        }:

            raise ValueError("Unsupported recording format")

        # Step 4: Create a temporary audio file

        with tempfile.TemporaryDirectory() as temp_dir:

            local_path = (
                Path(temp_dir) / f"recording{extension}"
            )

            local_path.write_bytes(audio_bytes)

            print("Transcription started")

            # Step 5: Call the AI engine

            from packages.engine.bridge import meeting_scope
            with meeting_scope(meeting.get("user_id")):
                segments = transcribe_audio(str(local_path))

        if extension==".webm" and audio_bytes.endswith(b"MCP1"):
            from speakers import label_segments
            label_segments(audio_bytes, segments)
        print("Segments generated:", len(segments))

        # Step 6: Save transcript to Supabase

        lease.require_current()
        completion = admin.rpc(
            "complete_job_v2",
            {
                "p_job_id": job_id,
                "p_token": job["lease_token"],
                "p_segments": segments
            }
        ).execute()

        if completion.data is not True:

            raise RuntimeError("Job completion rejected")

        print("Job completed:", job_id)

    except Exception as error:

        # Step 7: Handle processing failures

        safe_error = (
            f"Processing failed: {type(error).__name__}"
        )

        print(safe_error)

        try:

            failure = admin.rpc(
                "fail_work",
                {
                    "p_kind": "transcription",
                    "p_id": job_id,
                    "p_token": job["lease_token"],
                    "p_category": failure_category(error)
                }
            ).execute()

            if failure.data is not True:

                print("Failure update rejected; inspect job")

        except Exception:

            print("Could not update failed job; inspect job")

    finally:
        lease.__exit__()

    return True
