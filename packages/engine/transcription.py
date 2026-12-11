import os
import subprocess
import tempfile

from pathlib import Path
from dotenv import load_dotenv
from groq import Groq


ROOT = Path(__file__).resolve().parents[2]

load_dotenv(ROOT / ".env")


def transcribe_audio(audio_path: str):

    api_key = os.getenv("GROQ_API_KEY")

    if not api_key:
        raise ValueError("Missing GROQ_API_KEY")

    source = Path(audio_path)

    if not source.is_file():
        raise FileNotFoundError("Audio file not found")

    client = Groq(api_key=api_key, timeout=60, max_retries=1)

    with tempfile.TemporaryDirectory() as temp_dir:

        output_path = Path(temp_dir) / "processed.mp3"

        # Step 1: Preprocess audio using FFmpeg

        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i", str(source),
                "-vn",
                "-ac", "1",
                "-ar", "16000",
                "-b:a", "64k",
                str(output_path)
            ],
            check=True,
            capture_output=True,
            timeout=120
        )

        # Step 2: Check processed audio size

        if output_path.stat().st_size > 25_000_000:
            raise ValueError(
                "Processed audio exceeds transcription size limit"
            )

        # Step 3: Send audio to Groq Whisper

        with open(output_path, "rb") as audio_file:

            transcription = client.audio.transcriptions.create(
                file=audio_file,
                model="whisper-large-v3",
                response_format="verbose_json",
                timestamp_granularities=["segment"],
                temperature=0
            )

        # Step 4: Extract timestamped segments

        result = transcription.model_dump()

        segments = []

        for segment in result.get("segments") or []:

            text = segment["text"].strip()

            if not text:
                continue

            start_ms = max(
                0, round(segment["start"] * 1000)
            )

            end_ms = max(
                start_ms,
                round(segment["end"] * 1000)
            )

            segments.append({
                "start_ms": start_ms,
                "end_ms": end_ms,
                "text": text,
                "speaker_label": None
            })

        return segments
