"""Authenticated, bounded microphone preview. Final recording uses the durable upload queue."""
import asyncio
import os
import time
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from database import supabase
from packages.engine.live import transcribe_snapshot

router = APIRouter()
MAX_BYTES = 25 * 1024 * 1024


@router.websocket('/live')
async def live(ws: WebSocket):
    origins = {'http://localhost:3000', os.getenv('FRONTEND_URL', '').rstrip('/')}
    if ws.headers.get('origin') not in origins - {''}:
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        auth = await asyncio.wait_for(ws.receive_json(), timeout=10)
        if auth.get('consent') is not True or auth.get('format') not in ('webm', 'mp4'):
            await ws.close(code=1008, reason='Consent and supported audio format required')
            return
        token = auth.get('token')
        if not isinstance(token, str) or len(token) > 10000:
            await ws.close(code=1008, reason='Sign in required')
            return
        try:
            result = await asyncio.to_thread(supabase.auth.get_user, token)
            if not result.user:
                raise ValueError('Invalid token')
        except Exception:
            await ws.close(code=1008, reason='Sign in required')
            return
        await ws.send_json({'type': 'ready'})
        started, previous = time.monotonic(), 0.0
        while time.monotonic() - started < 1800:
            payload = await asyncio.wait_for(ws.receive_bytes(), timeout=120)
            if not payload or len(payload) > MAX_BYTES:
                await ws.close(code=1009, reason='Recording exceeds 25 MB')
                return
            if time.monotonic() - previous < 8:
                await ws.send_json({'type': 'error', 'message': 'Wait at least eight seconds between previews.'})
                continue
            previous = time.monotonic()
            try:
                preview = await asyncio.to_thread(transcribe_snapshot, payload, auth['format'])
                await ws.send_json({'type': 'transcript', **preview})
            except Exception:
                await ws.send_json({'type': 'error', 'message': 'Live preview unavailable. You can still stop and save the recording for processing.'})
        await ws.close(code=1000, reason='30 minute preview limit reached')
    except (WebSocketDisconnect, asyncio.TimeoutError):
        return
    except (ValueError, KeyError, TypeError):
        await ws.close(code=1008, reason='Invalid live message')
