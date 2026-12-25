"""Authenticated transcript, privacy and retrieval workflows."""
from datetime import datetime, timezone
import os
from urllib.parse import urlsplit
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
        page = admin.table('segments').select('*').eq('meeting_id', str(mid)).order('sequence_index').order('id').range(offset, offset + 499).execute().data
        result.extend(page)
        if len(page) < 500:
            return result
        offset += 500


@router.post('/transcripts', status_code=201)
def import_transcript(body: TranscriptInput, user=Depends(current_user)):
    mid = str(uuid4())
    result = admin.rpc('import_transcript', {
        'p_id': mid, 'p_user_id': str(user.id), 'p_title': body.title,
        'p_meeting_at': body.meeting_at.isoformat(),
        'p_segments': [s.model_dump() for s in body.segments],
    }).execute()
    if str(result.data) != mid:
        raise HTTPException(503, 'Transcript import did not complete. Please retry.')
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
        raise HTTPException(409, 'Transcript changed. Refresh and try again.')
    return {'saved': True, 'intelligence_invalidated': True}


def export_rows(table, mid):
    rows, offset = [], 0
    while True:
        page = admin.table(table).select('*').eq('meeting_id', str(mid)).order('id').range(offset, offset + 499).execute().data
        rows.extend(page)
        if len(page) < 500:
            return rows
        offset += 500


@router.get('/meetings/{mid}/export')
def export_meeting(mid: UUID, user=Depends(current_user)):
    meeting = owned(mid, user)
    intelligence = admin.table('meeting_intelligence').select('status,intelligence,is_stale,last_intelligence,reconciliation_suggestions').eq('meeting_id', str(mid)).execute().data
    tasks = export_rows('action_items', mid)
    history = export_rows('task_history', mid)
    return {'meeting': meeting, 'segments': all_segments(mid), 'intelligence': intelligence, 'tasks': tasks,
            'task_history': history, 'exported_at': datetime.now(timezone.utc).isoformat()}


@router.delete('/meetings/{mid}')
def delete_meeting(mid: UUID, user=Depends(current_user)):
    meeting = owned(mid, user)
    reservation = admin.rpc('begin_meeting_delete', {'p_meeting_id': str(mid), 'p_user_id': str(user.id)}).execute()
    if reservation.data is not True:
        raise HTTPException(409, 'Wait for processing to finish before deleting this meeting.')
    from packages.engine.deletion import finish_deletion
    if not finish_deletion(admin, str(mid), str(user.id), meeting.get('audio_path')):
        raise HTTPException(503, 'Deletion is pending. Cleanup will retry; you can also retry this request.')
    return {'deleted': True}


@router.get('/meetings/{mid}/audio')
def playback(mid: UUID, user=Depends(current_user)):
    meeting = owned(mid, user)
    if meeting['status'] == 'deleting' or not meeting.get('audio_path'):
        raise HTTPException(404, 'No recording for this meeting')
    result = admin.storage.from_(BUCKET).create_signed_url(meeting['audio_path'], 300)
    signed = result['signedURL']
    public = os.getenv('SUPABASE_PUBLIC_URL')
    if public:
        # The worker gateway hostname may only resolve inside Docker.
        origin = urlsplit(public)
        if origin.scheme not in ('http', 'https') or not origin.hostname or origin.username:
            raise HTTPException(503, 'Playback origin is not configured correctly')
        signed = urlsplit(signed)._replace(scheme=origin.scheme, netloc=origin.netloc).geturl()
    return {'url': signed, 'expires_in': 300}


class QuestionInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    question: str = Field(min_length=3, max_length=1000)
    meeting_id: UUID | None = None


@router.post('/ask')
def ask(body: QuestionInput, user=Depends(current_user)):
    from packages.engine.qa import answer_question, search_terms
    from packages.engine.provider import ProviderFailure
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
        from packages.engine.bridge import meeting_scope
        with meeting_scope(user.id):
            return answer_question(body.question, rows)
    except ProviderFailure as error:
        if error.category == "temporary":
            raise HTTPException(503, "AI provider is temporarily unavailable. Retry later.")
        raise HTTPException(503, "AI provider configuration or request was rejected. Contact the administrator.")
    except (ValueError, RuntimeError):
        raise HTTPException(503, 'AI answers are unavailable or could not be grounded. Try again or inspect the transcript.')
    except Exception:
        raise HTTPException(502, 'AI provider request failed. Please try again later.')
