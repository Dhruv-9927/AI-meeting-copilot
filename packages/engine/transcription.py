import os
import subprocess
import tempfile

from pathlib import Path
from dotenv import load_dotenv
from groq import Groq
from packages.engine.roman import roman_segments


ROOT = Path(__file__).resolve().parents[2]

load_dotenv(ROOT / ".env")


def transcribe_audio(audio_path: str, live: bool = False):

    api_key = os.getenv("GROQ_API_KEY")

    if os.getenv('COPILOT_AI_MODE') != 'local' and not api_key:
        raise ValueError("Missing GROQ_API_KEY")

    source = Path(audio_path)

    if not source.is_file():
        raise FileNotFoundError("Audio file not found")

    with tempfile.TemporaryDirectory() as temp_dir:

        output_path = Path(temp_dir) / "processed.mp3"

        # Step 1: Preprocess audio using FFmpeg

        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-protocol_whitelist", "file,pipe",
                "-format_whitelist", "matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,mp3,wav",
                "-i", str(source),
                "-vn",
                "-ac", "1",
                "-ar", "16000",
                "-b:a", "64k",
                str(output_path)
            ],
            check=True,
            capture_output=True,
            timeout=20 if live else 120
        )

        # Step 2: Check processed audio size

        if output_path.stat().st_size > 25_000_000:
            raise ValueError(
                "Processed audio exceeds transcription size limit"
            )

        from packages.engine import bridge
        rows = bridge.audio(output_path, live)
        if rows:
            return roman_segments(rows)
        from packages.engine.local_ai import route, transcribe_local
        rows = route(lambda: transcribe_local(output_path),
                     lambda: _groq(output_path, api_key, live))
        return roman_segments(rows)


def _groq(output_path, api_key, live):
    with Groq(api_key=api_key, timeout=30 if live else 60, max_retries=0) as client:
        # Step 3: Send audio to Groq Whisper

        with open(output_path, "rb") as audio_file:
            # Optional, static vocabulary only. Never populate from meeting history.
            context = os.getenv("ASR_VOCABULARY", "").strip()[:600]

            transcription = client.audio.transcriptions.create(
                file=audio_file,
                model="whisper-large-v3",
                response_format="verbose_json",
                timestamp_granularities=["segment"],
                temperature=0,
                **({"prompt": context} if context else {})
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
