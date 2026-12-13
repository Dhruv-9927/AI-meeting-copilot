from datetime import datetime
from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import UUID
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from main import app
from routes import workspace, meetings, live, tasks
from packages.engine.qa import Answer, Claim, ground_answer, search_terms, answer_question
from packages.engine.deadlines import normalize_deadline
from packages.engine.tasks import prepare_tasks

MID = '22222222-2222-4222-8222-222222222222'
SID = '33333333-3333-4333-8333-333333333333'
USER = '11111111-1111-4111-8111-111111111111'

def own(monkeypatch, **fields):
    row = {'id': MID, 'status': 'ready', 'audio_path': None, **fields}
    monkeypatch.setattr(workspace, 'owned', lambda *args: row)
    return row

def test_playback_public_origin_preserves_signature(client, monkeypatch):
    own(monkeypatch, audio_path='private/recording.wav')
    storage = MagicMock()
    monkeypatch.setattr(workspace, 'admin', storage)
    path = '/storage/v1/object/sign/meeting-audio/a%20b.wav?token=test%2Bvalue&download=1'
    storage.storage.from_.return_value.create_signed_url.return_value = {
        'signedURL': 'http://host.docker.internal:54321' + path}
    monkeypatch.setenv('SUPABASE_PUBLIC_URL', 'https://storage.example.test')
    assert client.get(f'/meetings/{MID}/audio').json()['url'] == 'https://storage.example.test' + path
    monkeypatch.delenv('SUPABASE_PUBLIC_URL')
    assert client.get(f'/meetings/{MID}/audio').json()['url'] == 'http://host.docker.internal:54321' + path

def test_auth_required():
    with TestClient(app) as client:
        assert client.get('/meetings').status_code == 401
        assert client.get('/tasks').status_code == 401
        assert client.post('/ask', json={'question':'launch'}).status_code == 401

@pytest.mark.parametrize('consent', [False, None])
def test_consent_required(client, consent):
    assert client.post('/meetings', json={'title':'Review','extension':'wav','consent':consent}).status_code == 422

def test_transcript_validation(client, monkeypatch):
    monkeypatch.setattr(workspace, "uuid4", lambda: UUID(MID))
    body = {'title':'Review','consent':True,'meeting_at':'2026-12-10T12:00:00+05:30','segments':[{'text':'Hello'}]}
    workspace.admin.rpc.return_value.execute.return_value.data = MID
    assert client.post('/transcripts', json=body).status_code == 201
    params = workspace.admin.rpc.call_args.args[1]
    assert params['p_user_id'] == USER
    assert params['p_segments'][0]['timestamp_verified'] is False
    body['segments'] = [{'text':'Hello','start_ms':10,'end_ms':5}]
    assert client.post('/transcripts', json=body).status_code == 422
    body['segments'] = [{'text':'   '}]
    assert client.post('/transcripts', json=body).status_code == 422
    body['segments'] = [{'text':'Valid'}]
    body['meeting_at'] = '2026-12-10T12:00:00'
    assert client.post('/transcripts', json=body).status_code == 422

def test_owned_uses_both_id_and_user(monkeypatch):
    query = MagicMock()
    query.select.return_value = query
    query.eq.return_value = query
    query.execute.return_value.data = []
    monkeypatch.setattr(meetings.admin, 'table', lambda _: query)
    with pytest.raises(HTTPException) as exc:
        meetings.owned(UUID(MID), SimpleNamespace(id=USER))
    assert exc.value.status_code == 404
    assert query.eq.call_args_list[0].args == ('id', MID)
    assert query.eq.call_args_list[1].args == ('user_id', USER)

def test_foreign_meeting_blocks_export_and_delete(client, monkeypatch):
    def deny(*args): raise HTTPException(404, 'Meeting not found')
    monkeypatch.setattr(workspace, 'owned', deny)
    assert client.get(f'/meetings/{MID}/export').status_code == 404
    assert client.delete(f'/meetings/{MID}').status_code == 404
    workspace.admin.storage.from_.assert_not_called()

def test_edit_conflict(client, monkeypatch):
    own(monkeypatch)
    workspace.admin.rpc.return_value.execute.return_value.data = False
    response = client.patch(f'/meetings/{MID}/segments/{SID}', json={'text':'Corrected','expected_text':'Original','speaker_label':'Asha','expected_speaker':None})
    assert response.status_code == 409
    assert workspace.admin.rpc.call_args.args[1]['p_expected_text'] == 'Original'

def test_delete_blocks_active_processing(client, monkeypatch):
    own(monkeypatch, audio_path='private/recording.wav')
    workspace.admin.rpc.return_value.execute.return_value.data = False
    assert client.delete(f'/meetings/{MID}').status_code == 409
    workspace.admin.storage.from_.assert_not_called()

def deletion_rpc(name, args):
    result = [{'lease_token':'lease', 'audio_path':'private/recording.wav'}] if name == 'claim_recording_deletion' else True
    return SimpleNamespace(execute=lambda: SimpleNamespace(data=result))


def test_storage_failure_preserves_database(client, monkeypatch):
    own(monkeypatch, audio_path='private/recording.wav')
    workspace.admin.rpc.side_effect = deletion_rpc
    workspace.admin.storage.from_.return_value.list.return_value = [{'name':'recording.wav'}]
    workspace.admin.storage.from_.return_value.remove.side_effect = RuntimeError('storage failed')
    assert client.delete(f'/meetings/{MID}').status_code == 503
    assert workspace.admin.rpc.call_args.args[0] == 'fail_recording_deletion'
    assert not any(c.args[0] == 'finish_recording_deletion' for c in workspace.admin.rpc.call_args_list)


def test_delete_removes_storage_before_row(client, monkeypatch):
    own(monkeypatch, audio_path='private/recording.wav')
    workspace.admin.rpc.side_effect = deletion_rpc
    workspace.admin.storage.from_.return_value.list.side_effect = [[{'name':'recording.wav'}], []]
    assert client.delete(f'/meetings/{MID}').status_code == 200
    calls = [str(c) for c in workspace.admin.mock_calls]
    assert next(i for i,c in enumerate(calls) if '.remove(' in c) < next(i for i,c in enumerate(calls) if 'finish_recording_deletion' in c)


def test_question_scoped_to_authenticated_user(client):
    workspace.admin.rpc.return_value.execute.return_value.data = []
    response = client.post('/ask', json={'question':'Who owns launch?'})
    assert response.status_code == 200
    assert response.json()['insufficient_evidence'] is True
    assert workspace.admin.rpc.call_args.args[1]['p_user_id'] == USER

def test_citations_must_exist_in_retrieved_sources():
    source = {'id':SID,'text':'Asha owns launch','start_ms':12000}
    valid = Answer(claims=[Claim(text='Asha owns launch.',evidence_segment_ids=[SID])])
    assert ground_answer(valid,[source])['claims'][0]['sources'][0]['start_ms'] == 12000
    invalid = Answer(claims=[Claim(text='Other claim',evidence_segment_ids=[MID])])
    with pytest.raises(ValueError): ground_answer(invalid,[source])
    assert answer_question('What happened?',[])['insufficient_evidence']

def test_keyword_search_preserves_names():
    assert search_terms('Who owns the launch for Asha?') == 'owns OR launch OR asha'

def test_task_requires_review_before_completion(client,monkeypatch):
    monkeypatch.setattr(tasks,'owned_task',lambda *args:{'text':'Ship','owner_name':None,'due_at':None,'status':'open','needs_review':True})
    assert client.patch('/tasks/'+SID,json={'status':'done'}).status_code == 409

def test_deadlines_use_actual_meeting_date_and_ist():
    result = prepare_tasks({'action_items':[{'text':'Ship','owner_name':'Asha','due_text':'tomorrow','evidence_segment_ids':[SID]}]},'2026-12-10T14:30:00+05:30')
    assert result[0]['due_at'] == '2026-12-11T18:29:59+00:00'
    assert result[0]['needs_review']
    assert normalize_deadline('kal tak',datetime.fromisoformat('2026-12-10T14:30:00+05:30')) is None

def test_websocket_requires_origin_and_consent():
    with TestClient(app) as client:
        with pytest.raises(Exception):
            with client.websocket_connect('/live',headers={'origin':'https://attacker.invalid'}): pass
        with client.websocket_connect('/live',headers={'origin':'http://localhost:3000'}) as ws:
            ws.send_json({'token':'fake','format':'webm','consent':False})
            assert ws.receive()['code'] == 1008

def test_websocket_authenticated_preview(monkeypatch):
    live.supabase.auth.get_user.return_value = SimpleNamespace(user=SimpleNamespace(id=USER))
    live.admin.rpc.return_value.execute.return_value.data = [{'id': SID, 'reserved_seconds': 1800}]
    monkeypatch.setattr(live,'transcribe_snapshot',lambda payload,extension,duration:{'window_start_ms':0,'segments':[{'text':'Hello','start_ms':0,'end_ms':1000}]})
    with TestClient(app) as client:
        with client.websocket_connect('/live',headers={'origin':'http://localhost:3000'}) as ws:
            ws.send_json({'token':'fake','format':'webm','consent':True})
            assert ws.receive_json()['type'] == 'ready'
            ws.send_bytes(b'audio-fixture')
            assert ws.receive_json()['segments'][0]['text'] == 'Hello'
