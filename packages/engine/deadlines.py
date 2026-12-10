import re

from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo


IST = ZoneInfo("Asia/Kolkata")

WEEKDAYS = {
    "monday": 0,
    "tuesday": 1,
    "wednesday": 2,
    "thursday": 3,
    "friday": 4,
    "saturday": 5,
    "sunday": 6
}

MONTHS = {
    "january": 1,
    "february": 2,
    "march": 3,
    "april": 4,
    "may": 5,
    "june": 6,
    "july": 7,
    "august": 8,
    "september": 9,
    "october": 10,
    "november": 11,
    "december": 12
}


def normalize_deadline(due_text, meeting_at):

    if not due_text or not due_text.strip():
        return None

    if meeting_at.tzinfo is None:
        raise ValueError(
            "Meeting timestamp must include timezone"
        )

    text = due_text.strip().lower()

    text = re.sub(r"\s+", " ", text)

    text = re.sub(
        r"^(by|before|on)\s+",
        "",
        text
    )

    meeting_date = meeting_at.astimezone(IST).date()

    target_date = None

    if text in ("today", "eod", "end of day"):

        target_date = meeting_date

    elif text == "tomorrow":

        target_date = meeting_date + timedelta(days=1)

    elif text == "day after tomorrow":

        target_date = meeting_date + timedelta(days=2)

    elif text in WEEKDAYS:

        target_weekday = WEEKDAYS[text]

        days_ahead = (
            target_weekday - meeting_date.weekday()
        ) % 7

        target_date = (
            meeting_date + timedelta(days=days_ahead)
        )

    else:

        relative = re.fullmatch(
            r"in (\d+) days?",
            text
        )

        explicit_date = re.fullmatch(
            r"(\d{1,2}) "
            r"([a-z]+)"
            r"(?: (\d{4}))?",
            text
        )

        if relative:

            days = int(relative.group(1))

            if days > 3650:
                return None

            target_date = (
                meeting_date + timedelta(days=days)
            )

        elif explicit_date:

            day = int(explicit_date.group(1))

            month = MONTHS.get(
                explicit_date.group(2)
            )

            if month is None:
                return None

            year = (
                int(explicit_date.group(3))
                if explicit_date.group(3)
                else meeting_date.year
            )

            try:

                target_date = datetime(
                    year,
                    month,
                    day
                ).date()

                if (
                    explicit_date.group(3) is None
                    and target_date < meeting_date
                ):
                    return None

            except ValueError:

                return None

    if target_date is None:
        return None

    deadline_ist = datetime.combine(
        target_date,
        time(23, 59, 59),
        tzinfo=IST
    )

    deadline_utc = deadline_ist.astimezone(
        timezone.utc
    )

    return deadline_utc.isoformat()