"""Single relay, no durable meeting data or incoming client listener on the laptop."""
import asyncio, hmac, secrets, os
from pathlib import Path
from fastapi import FastAPI, WebSocket, Request, HTTPException

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
key = Path(os.environ.get('BRIDGE_KEY_FILE','/run/bridge.key')).read_text().strip()
assert len(key) >= 40
peer = None
pending = {}
limits = {'audio':180, 'live':24, 'extract':90, 'answer':35, 'verify':30}


@app.websocket('/compute/v1')
async def connect(ws: WebSocket):
    global peer
    if ws.headers.get('origin') or not hmac.compare_digest(ws.headers.get('authorization','').encode(), ('Bearer '+key).encode()) or peer:
        return await ws.close(code=1008)
    peer = ws
    try:
        await ws.accept()
        while True:
            msg = await ws.receive_json()
            future = pending.get(msg.get('id'))
            if future and not future.done():
                future.set_result(msg.get('value'))
    except Exception:
        pass
    finally:
        peer = None
        for future in pending.values():
            if not future.done():
                future.set_result(None)


@app.get('/ready')
async def ready():
    return {'connected':peer is not None,'busy':bool(pending)}


@app.post('/job/{kind}')
async def job(kind:str,request:Request):
    if not peer or pending or kind not in limits:
        raise HTTPException(503)
    if not 0<int(request.headers.get('content-length',0))<34000000:
        raise HTTPException(413)
    data = await request.json()
    ws = peer
    if pending or not ws:
        raise HTTPException(503)
    nonce = secrets.token_hex(16)
    future = pending[nonce] = asyncio.get_running_loop().create_future()
    try:
        async with asyncio.timeout(limits[kind]):
            await ws.send_json(dict(id=nonce,kind=kind,data=data))
            result = await future
            if result is not None:
                return {'value':result}
    except Exception:
        if ws == peer:
            try:
                await asyncio.wait_for(ws.close(), 1)
            except Exception:
                pass
    finally:
        pending.pop(nonce,None)
    raise HTTPException(503)
