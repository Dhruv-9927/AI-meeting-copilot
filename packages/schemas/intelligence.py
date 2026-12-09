from pydantic import BaseModel, ConfigDict


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Decision(StrictModel):
    text: str
    evidence_segment_ids: list[str]


class ActionItem(StrictModel):
    text: str
    owner_name: str | None
    due_text: str | None
    needs_review: bool
    evidence_segment_ids: list[str]


class OpenQuestion(StrictModel):
    text: str
    evidence_segment_ids: list[str]


class MeetingIntelligence(StrictModel):
    summary: str
    minutes: list[str]
    decisions: list[Decision]
    action_items: list[ActionItem]
    open_questions: list[OpenQuestion]
    async_update: str