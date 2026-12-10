from datetime import datetime
from zoneinfo import ZoneInfo

from packages.engine.deadlines import normalize_deadline


IST = ZoneInfo("Asia/Kolkata")

meeting_at = datetime(
    2026, 12, 10,
    14, 30,
    tzinfo=IST
)

tests = [
    ("today", "2026-12-10"),
    ("tomorrow", "2026-12-11"),
    ("day after tomorrow", "2026-12-12"),
    ("Friday", "2026-12-11"),
    ("Monday", "2026-12-14"),
    ("in 3 days", "2026-12-13"),
    ("by 20 December", "2026-12-20"),
    ("25 December 2026", "2026-12-25"),
    ("kal tak", None),
    ("ASAP", None),
    ("next week", None),
    ("31 February", None),
    ("", None),
    (None, None)
]

passed = 0

for text, expected in tests:

    result = normalize_deadline(text, meeting_at)

    actual = None

    if result is not None:
        actual = (
            datetime.fromisoformat(result)
            .astimezone(IST)
            .date()
            .isoformat()
        )

    if actual == expected:
        passed += 1
        print(f"PASS: {text!r} -> {actual}")

    else:
        print(
            f"FAIL: {text!r} "
            f"expected={expected}, "
            f"actual={actual}"
        )

print(f"\nPassed {passed}/{len(tests)} tests")

assert passed == len(tests)