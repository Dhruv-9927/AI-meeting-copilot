"""Authenticated transcript, privacy and retrieval workflows."""
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from auth import current_user
from database import admin
from routes.meetings import owned, BUCKET

router = APIRouter()


class SegmentInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    text: str = Field(min_length=1, max_length=10000)
    speaker_label: str | None = Field(default=None, max_length=200)
    start_ms: int = Field(default=0, ge=0, le=86400000)
    end_ms: int = Field(default=0, ge=0, le=86400000)
    timestamp_verified: bool = False

    @model_validator(mode='after')
    def valid_times(self):
        if self.end_ms < self.start_ms:
            raise ValueError('End time must follow start time')
        return self


class TranscriptInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    consent: Literal[True]
    meeting_at: datetime
    segments: list[SegmentInput] = Field(min_length=1, max_length=900)

    @field_validator('meeting_at')
    @classmethod
    def aware(cls, value):
        if value.tzinfo is None:
            raise ValueError('Meeting time must include a timezone')
        return value

    @model_validator(mode='after')
    def bounded(self):
        if sum(len(s.text) for s in self.segments) > 60000:
            raise ValueError('Transcript exceeds 60,000 characters')
        if sum(len(s.text) + 220 for s in self.segments) > 95000:
            raise ValueError('Too many transcript turns for one extraction. Split this transcript into smaller meetings.')
        return self


class SegmentEdit(BaseModel):
    model_config = ConfigDict(extra='forbid')
    text: str = Field(min_length=1, max_length=10000)
    speaker_label: str | None = Field(default=None, max_length=200)
    expected_text: str
    expected_speaker: str | None = None

    @field_validator('text')
    @classmethod
    def nonempty(cls, value):
        if not value.strip():
            raise ValueError('Transcript text is required')
        return value.strip()


def all_segments(mid):
    result = []
    offset = 0
    while True:
        page = admin.table('segments').select('*').eq('meeting_id', str(mid)).order('start_ms').order('id').range(offset, offset + 499).execute().data
        result.extend(page)
        if len(page) < 500:
            return result
        offset += 500


@router.post('/transcripts', status_code=201)
def import_transcript(body: TranscriptInput, user=Depends(current_user)):
    mid = str(uuid4())
    admin.rpc('import_transcript', {
        'p_id': mid, 'p_user_id': str(user.id), 'p_title': body.title,
        'p_meeting_at': body.meeting_at.isoformat(),
        'p_segments': [s.model_dump() for s in body.segments],
    }).execute()
    return {'id': mid}


@router.patch('/meetings/{mid}/segments/{sid}')
def edit_segment(mid: UUID, sid: UUID, body: SegmentEdit, user=Depends(current_user)):
    owned(mid, user)
    result = admin.rpc('edit_segment', {
        'p_meeting_id': str(mid), 'p_user_id': str(user.id), 'p_segment_id': str(sid),
        'p_text': body.text, 'p_speaker': (body.speaker_label or '').strip() or None,
        'p_expected_text': body.expected_text, 'p_expected_speaker': body.expected_speaker,
    }).execute()
    if result.data is not True:
        raise HTTPException(409, 'Transcript changed or AI processing is active. Refresh and try again.')
    return {'saved': True, 'intelligence_invalidated': True}


@router.get('/meetings/{mid}/export')
def export_meeting(mid: UUID, user=Depends(current_user)):
    meeting = owned(mid, user)
    intelligence = admin.table('meeting_intelligence').select('status,intelligence').eq('meeting_id', str(mid)).execute().data
    tasks = admin.table('action_items').select('*').eq('meeting_id', str(mid)).execute().data
    return {'meeting': meeting, 'segments': all_segments(mid), 'intelligence': intelligence, 'tasks': tasks,
            'exported_at': datetime.now(timezone.utc).isoformat()}


@router.delete('/meetings/{mid}')
def delete_meeting(mid: UUID, user=Depends(current_user)):
    meeting = owned(mid, user)
    reservation = admin.rpc('begin_meeting_delete', {'p_meeting_id': str(mid), 'p_user_id': str(user.id)}).execute()
    if reservation.data is not True:
        raise HTTPException(409, 'Wait for processing to finish before deleting this meeting.')
    # Delete storage first: if storage fails the DB record remains available for retry.
    if meeting.get('audio_path'):
        admin.storage.from_(BUCKET).remove([meeting['audio_path']])
    admin.table('meetings').delete().eq('id', str(mid)).eq('user_id', str(user.id)).execute()
    return {'deleted': True}


@router.get('/meetings/{mid}/audio')
def playback(mid: UUID, user=Depends(current_user)):
    meeting = owned(mid, user)
    if not meeting.get('audio_path'):
        raise HTTPException(404, 'No recording for this meeting')
    result = admin.storage.from_(BUCKET).create_signed_url(meeting['audio_path'], 300)
    return {'url': result['signedURL'], 'expires_in': 300}


class QuestionInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    question: str = Field(min_length=3, max_length=1000)
    meeting_id: UUID | None = None


@router.post('/ask')
def ask(body: QuestionInput, user=Depends(current_user)):
    from packages.engine.qa import answer_question, search_terms
    if body.meeting_id:
        owned(body.meeting_id, user)
    rows = admin.rpc('search_transcripts', {
        'p_user_id': str(user.id), 'p_query': search_terms(body.question),
        'p_meeting_id': str(body.meeting_id) if body.meeting_id else None,
    }).execute().data
    # A single selected meeting can answer broad questions such as "summarize this".
    if body.meeting_id and not rows:
        meeting = owned(body.meeting_id, user)
        segments = all_segments(body.meeting_id)
        if len(segments) <= 100 and sum(len(s['text']) for s in segments) <= 60000:
            rows = [dict(s, title=meeting['title']) for s in segments]
    try:
        return answer_question(body.question, rows)
    except (ValueError, RuntimeError):
        raise HTTPException(503, 'AI answers are unavailable or could not be grounded. Try again or inspect the transcript.')
    except Exception:
        raise HTTPException(502, 'AI provider request failed. Please try again later.')
