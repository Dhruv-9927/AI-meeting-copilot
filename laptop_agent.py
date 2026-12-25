"""Outbound-only private beta compute agent. Never log requests or responses."""
import os
os.environ['COPILOT_AI_MODE']='local'
os.environ['HF_HUB_OFFLINE']='1'
import asyncio, base64, io, json, logging, time, ctypes
from pathlib import Path
from types import SimpleNamespace
import httpx
from websockets.asyncio.client import connect
from packages.engine.local_ai import generate_local, transcribe_local
from packages.engine.intelligence import Extraction
from packages.engine.qa import Answer, Verification

root=Path.home()/'.copilot-compute'
url='wss://copilot-agls2kgxgiirm.centralindia.cloudapp.azure.com/compute/v1'
logging.disable(logging.CRITICAL)


def record(status):
    with (root/'status.log').open('a',encoding='ascii') as f:
        f.write(time.strftime('%Y-%m-%d %H:%M:%S ')+status+'\n')


def process(job):
    kind=job['kind']
    data=job['data']
    if kind in ('audio','live'):
        raw=base64.b64decode(data,validate=True)
        if not raw or len(raw)>25000000:
            raise ValueError()
        glossary = root / "names.txt"
        names = ""
        if glossary.is_file():
            entries = glossary.read_text(encoding="utf-8-sig").splitlines()
            names = ", ".join(dict.fromkeys(n.strip() for n in entries
                              if n.strip() and len(n) <= 60))[:300]
            if names:
                names += "."
        return transcribe_local(io.BytesIO(raw), names=names)
    schema={'extract':Extraction,'answer':Answer,'verify':Verification}[kind]
    config=SimpleNamespace(response_json_schema=schema.model_json_schema(),
                           system_instruction=data['instructions'])
    contents=json.loads(data['contents'])
    rows=contents if kind=='extract' else contents['evidence']
    # Short identifiers are scoped to one request. Restore the server's IDs
    # before validation and never accept citations outside this evidence set.
    ids={str(row['id']):str(i+1) for i,row in enumerate(rows)}
    reverse={v:k for k,v in ids.items()}
    if len(ids)!=len(rows):
        raise ValueError('Duplicate source')
    for row in rows:
        row['id']=ids[str(row['id'])]
        if kind!='extract':
            for key in list(row):
                if key not in ('id','text','start_ms','end_ms','speaker_label'):
                    del row[key]
    if kind=='verify':
        for claim in contents['claims']:
            claim['evidence_segment_ids']=[ids[k] for k in claim['evidence_segment_ids']]
    reply=generate_local(json.dumps(contents,ensure_ascii=False),config)
    result=schema.model_validate_json(reply.text).model_dump()
    for field in ('claims','decisions','action_items','open_questions'):
        for item in result.get(field,[]):
            item['evidence_segment_ids']=[reverse[k] for k in item['evidence_segment_ids']]
    return result


async def serve(ws):
    async for msg in ws:
        job=json.loads(msg)
        start=time.monotonic()
        kind=job['kind']
        if kind not in ('audio','live','extract','answer','verify'):
            return
        try:
            value=await asyncio.to_thread(process,job)
        except Exception:
            value=None
        await ws.send(json.dumps(dict(id=job['id'],value=value)))
        record(f"{kind} {'ok' if value is not None else 'unavailable'} {time.monotonic()-start:.1f}s")


async def main():
    key=(root/'agent.key').read_text().strip()
    delay=2
    while True:
        try:
            async with connect(url,additional_headers={'Authorization':'Bearer '+key},
                    proxy=None,compression=None,max_size=34000000,ping_interval=8,
                    ping_timeout=8,close_timeout=2,open_timeout=8) as ws:
                record('connected')
                delay=2
                await serve(ws)
        except Exception:
            pass
        if delay==2:
            record('disconnected')
        await asyncio.sleep(delay)
        delay=min(delay*2,30)


if __name__=='__main__':
    import msvcrt
    lock=(root/'agent.lock').open('a+b')
    msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
    asyncio.run(main())
