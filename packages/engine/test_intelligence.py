import json

from packages.engine.intelligence import (
    generate_intelligence
)


segments = [

    {
        "id": "segment-1",
        "start_ms": 0,
        "end_ms": 6000,
        "text": "Today we discussed production testing and backend security.",
        "speaker_label": None
    },

    {
        "id": "segment-2",
        "start_ms": 6000,
        "end_ms": 14000,
        "text": "Dhruv will improve backend security by Friday.",
        "speaker_label": None
    },

    {
        "id": "segment-3",
        "start_ms": 14000,
        "end_ms": 22000,
        "text": "Vidhu will improve the dashboard and transcript interface.",
        "speaker_label": None
    },

    {
        "id": "segment-4",
        "start_ms": 22000,
        "end_ms": 30000,
        "text": "We decided to prioritize summarization before speaker identification.",
        "speaker_label": None
    },

    {
        "id": "segment-5",
        "start_ms": 30000,
        "end_ms": 38000,
        "text": "We still need to decide where to deploy the background worker.",
        "speaker_label": None
    },

    {
        "id": "segment-6",
        "start_ms": 38000,
        "end_ms": 46000,
        "text": "Someone needs to prepare project documentation by Monday, but we have not assigned anyone yet.",
        "speaker_label": None
    }

]


if __name__ == "__main__":

    result = generate_intelligence(segments)

    print(
        json.dumps(
            result,
            indent=2,
            ensure_ascii=False
        )
    )