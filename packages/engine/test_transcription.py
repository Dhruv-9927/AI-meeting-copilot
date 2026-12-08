import sys
import json

from transcription import transcribe_audio


if __name__ == "__main__":

    if len(sys.argv) != 2:
        raise SystemExit(
            "Usage: python test_transcription.py <audio_path>"
        )

    print("Transcription started...")

    segments = transcribe_audio(sys.argv[1])

    print(json.dumps(
        segments,
        indent=2,
        ensure_ascii=False
    ))

    print("Total segments:", len(segments))

    print("Transcription completed successfully!")