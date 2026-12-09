import os
import json

from pathlib import Path
from dotenv import load_dotenv

from google import genai
from google.genai import types

from packages.engine.prompts import (
    INTELLIGENCE_SYSTEM_PROMPT
)

from packages.schemas.intelligence import (
    MeetingIntelligence
)


ROOT = Path(__file__).resolve().parents[2]

load_dotenv(ROOT / ".env")


def validate_evidence(result, segments):

    valid_ids = {
        str(segment["id"])
        for segment in segments
    }

    extracted_items = (
        result.decisions
        + result.action_items
        + result.open_questions
    )

    for item in extracted_items:

        if not item.text.strip():
            raise ValueError(
                "Empty intelligence item"
            )

        if not item.evidence_segment_ids:
            raise ValueError(
                "Missing supporting evidence"
            )

        if not set(
            item.evidence_segment_ids
        ).issubset(valid_ids):
            raise ValueError(
                "Invalid evidence segment ID"
            )

        item.evidence_segment_ids = list(
            dict.fromkeys(
                item.evidence_segment_ids
            )
        )

    for task in result.action_items:

        if task.owner_name is not None:
            task.owner_name = (
                task.owner_name.strip() or None
            )

        if task.due_text is not None:
            task.due_text = (
                task.due_text.strip() or None
            )

        task.needs_review = True

    if not result.summary.strip():
        raise ValueError("Empty summary")

    if not result.async_update.strip():
        raise ValueError("Empty async update")

    return result


def generate_intelligence(segments):

    api_key = os.getenv("GEMINI_API_KEY")

    model = os.getenv("GEMINI_MODEL")

    if not api_key:
        raise ValueError(
            "Missing GEMINI_API_KEY"
        )

    if not model:
        raise ValueError(
            "Missing GEMINI_MODEL"
        )

    if not segments:
        raise ValueError(
            "Transcript is empty"
        )

    transcript = []

    for segment in segments:

        text = segment["text"].strip()

        if not text:
            continue

        transcript.append({

            "id": str(segment["id"]),

            "start_ms": segment["start_ms"],

            "end_ms": segment["end_ms"],

            "speaker_label": segment.get(
                "speaker_label"
            ),

            "text": text

        })

    if not transcript:
        raise ValueError(
            "No spoken content found"
        )

    transcript_json = json.dumps(
        transcript,
        ensure_ascii=False
    )

    if len(transcript_json) > 100000:
        raise ValueError(
            "Transcript exceeds intelligence limit"
        )

    client = genai.Client(
        api_key=api_key
    )

    response = client.models.generate_content(

        model=model,

        contents=transcript_json,

        config=types.GenerateContentConfig(

            system_instruction=(
                INTELLIGENCE_SYSTEM_PROMPT
            ),

            temperature=0.1,

            response_mime_type="application/json",

            response_json_schema=(
                MeetingIntelligence.model_json_schema()
            )

        )

    )

    if not response.text:
        raise ValueError(
            "Empty Gemini response"
        )

    result = MeetingIntelligence.model_validate_json(
        response.text
    )

    result = validate_evidence(
        result,
        transcript
    )

    return result.model_dump(
        mode="json"
    )