import os
import json
import re
from typing import Literal

from pathlib import Path
from dotenv import load_dotenv

from packages.engine.provider import generate
from google.genai import types

from packages.engine.prompts import (
    INTELLIGENCE_SYSTEM_PROMPT
)

from packages.schemas.intelligence import (
    ActionItem, MeetingIntelligence
)


class OwnerEvidence(ActionItem):
    ownership: Literal['named', 'self', 'uncertain']
    owner_quote: str | None


class Extraction(MeetingIntelligence):
    action_items: list[OwnerEvidence]


def supported_owner(task, sources):
    """Abstain on missing or ambiguous provenance. Never supply a missing name."""
    name = (task.owner_name or '').strip()
    quote = (task.owner_quote or '').strip()
    if not name or not quote or task.ownership == 'uncertain':
        return None
    if re.fullmatch(r'(?i:we|they|team|someone|i|you|speaker[ _-]*\d+|unknown|tbd)', name):
        return None
    matches = [s for s in sources if str(s['id']) in task.evidence_segment_ids
               and quote in s['text']]
    if not matches or re.search(r'(?i)\b(maybe|might|could|if|not|never|nahi|shayad)\b|\?', quote):
        return None
    if task.ownership == 'self' and any(
        (s.get('speaker_label') or '').startswith(('Meet · ', 'You (microphone)', 'Meeting audio'))
        for s in matches
    ):
        return None
    if task.ownership == 'self':
        if (len(matches) == 1 and (matches[0].get('speaker_label') or '').strip().casefold() == name.casefold()
                and re.search(r"(?i)\b(i will|i['’]ll|i am taking|main|मैं)\b", quote)):
            return matches[0]['speaker_label'].strip()
        return None
    hit = re.search(r'(?<!\w)' + re.escape(name) + r'(?!\w)', quote, re.I)
    if not hit or re.search(r'(?i)\b(for|cc|inform|ask|copy)\s*$|(?<!assigned )\bto\s*$', quote[:hit.start()]):
        return None
    # ASR can join a name and an adjacent transliterated word. Never guess
    # the split. Require independent confirmation in a second turn or label.
    if (len(name.split()) > 1 and re.search('[A-Za-z]', quote)
            and re.search('[\u0900-\u097f]', quote)
            and not any((s.get('speaker_label') or '').strip().casefold() == name.casefold()
                        or (s not in matches and re.search(r'(?<!\w)' + re.escape(name) + r'(?!\w)', s['text'], re.I))
                        for s in sources)):
        return None
    tail = quote[hit.end():].strip()
    if not re.search(r'\w', tail) and not re.search(r'(?i)\b(owner|assigned to)\s*:?\s*$', quote[:hit.start()]):
        return None
    if re.match(r'(?i)(ko|or|and|ya|aur|को|asked|suggested|requested|mentioned|declined|refused)\b', tail):
        return None
    return hit.group()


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

    if os.getenv('COPILOT_AI_MODE') != 'local' and not api_key:
        raise ValueError(
            "Missing GEMINI_API_KEY"
        )

    if os.getenv('COPILOT_AI_MODE') != 'local' and not model:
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

            "start_ms": segment["start_ms"] if segment.get("timestamp_verified", True) else None,

            "end_ms": segment["end_ms"] if segment.get("timestamp_verified", True) else None,
            "sequence_index": segment.get("sequence_index"),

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

    response = generate(

        contents=transcript_json,

        config=types.GenerateContentConfig(

            system_instruction=(
                INTELLIGENCE_SYSTEM_PROMPT
            ),

            temperature=0.1,

            response_mime_type="application/json",

            response_json_schema=(
                Extraction.model_json_schema()
            )

        )

    )

    if not response.text:
        raise ValueError(
            "Empty AI response"
        )

    result = Extraction.model_validate_json(
        response.text
    )

    result = validate_evidence(
        result,
        transcript
    )

    for task in result.action_items:
        task.owner_name = supported_owner(task, transcript)
    return result.model_dump(mode="json", exclude={'action_items': {'__all__': {'ownership', 'owner_quote'}}})
