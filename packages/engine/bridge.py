"""Beta router. The server owns account authorization and fallback."""
import base64
from contextlib import contextmanager
from contextvars import ContextVar
import json
import os
from types import SimpleNamespace
import httpx

active=ContextVar('laptop_authorized',default=False)
timeouts={'audio':185,'live':28,'extract':95,'answer':40,'verify':35}


@contextmanager
def meeting_scope(user_id):
    allowed=os.getenv('LAPTOP_USER_ID')
    token=active.set(bool(allowed and user_id and str(user_id)==allowed))
    try:
        yield
    finally:
        active.reset(token)


def request(kind, payload):
    if not active.get():
        return None
    try:
        with httpx.Client(base_url='http://compute:8080',trust_env=False,
                          timeout=httpx.Timeout(timeouts[kind],connect=2)) as client:
            status=client.get('/ready',timeout=2).json()
            if status['connected'] and not status['busy']:
                res=client.post('/job/'+kind,json=payload())
                res.raise_for_status()
                value=res.json()['value']
                print('Copilot local result',kind,flush=True)
                return value
    except Exception:
        pass
    print('Copilot cloud fallback',kind,flush=True)
    return None


def audio(path,live):
    rows=request('live' if live else 'audio',lambda:base64.b64encode(path.read_bytes()).decode())
    if not isinstance(rows,list) or not 0<len(rows)<1000:
        return None
    previous=-1
    for row in rows:
        if not isinstance(row,dict) or set(row)!={'start_ms','end_ms','text','speaker_label'}:
            return None
        if not (isinstance(row['text'],str) and 0<len(row['text'].strip())<=10000
                and row['speaker_label'] is None and type(row['start_ms']) is int
                and type(row['end_ms']) is int and previous<=row['start_ms']
                and 0<=row['start_ms']<=row['end_ms']<=86400000):
            return None
        previous=row['start_ms']
    return rows


def generate(contents,config):
    if not active.get():
        return None
    kind={'Extraction':'extract','Answer':'answer','Verification':'verify'}.get(
        config.response_json_schema.get('title'))
    if not kind or len((contents+config.system_instruction).encode())>5800:
        return None
    result=request(kind,lambda:dict(contents=contents,instructions=config.system_instruction))
    if result is None:
        return None
    try:
        from packages.engine.intelligence import Extraction, validate_evidence
        from packages.engine.qa import Answer, Verification, ground_answer
        schema={'extract':Extraction,'answer':Answer,'verify':Verification}[kind]
        parsed=schema.model_validate(result)
        inputs=json.loads(contents)
        if kind=='extract':
            validate_evidence(parsed,inputs)
        elif kind=='answer':
            ground_answer(parsed,inputs['evidence'])
        elif sorted(v.index for v in parsed.verdicts)!=list(range(len(inputs['claims']))):
            return None
        return SimpleNamespace(text=parsed.model_dump_json())
    except Exception:
        return None
