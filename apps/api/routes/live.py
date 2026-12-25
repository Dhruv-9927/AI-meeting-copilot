"""Authenticated microphone preview, with shared quotas and bounded media work."""
import asyncio
import json
import os
import time
from threading import BoundedSemaphore
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from database import supabase, admin
from packages.engine.live import transcribe_snapshot

router = APIRouter()
MAX_BYTES = 25 * 1024 * 1024
PREVIEW_SLOTS = BoundedSemaphore(max(1, min(8, int(os.getenv('LIVE_PROCESS_CONCURRENCY', '2')))))


def preview(payload, extension, duration, user_id=None):
    if not PREVIEW_SLOTS.acquire(blocking=False):
        raise RuntimeError('Preview capacity reached')
    try:
        from packages.engine.bridge import meeting_scope
        with meeting_scope(user_id):
            return transcribe_snapshot(payload, extension, duration)
    finally:
        PREVIEW_SLOTS.release()


async def rpc(name, args):
    return await asyncio.to_thread(lambda: admin.rpc(name, args).execute().data)


@router.websocket('/live')
async def live(ws: WebSocket):
    origins = {os.getenv('FRONTEND_URL', 'http://localhost:3000').rstrip('/')}
    if ws.headers.get('origin') not in origins - {''}:
        await ws.close(code=1008)
        return
    await ws.accept()
    session = user_id = heartbeat = None
    stopped = asyncio.Event()
    try:
        raw = await asyncio.wait_for(ws.receive_text(), timeout=10)
        if len(raw) > 12000:
            raise ValueError('Oversized handshake')
        auth = json.loads(raw)
        if not isinstance(auth, dict) or auth.get('consent') is not True or auth.get('format') not in ('webm', 'mp4'):
            raise ValueError('Invalid handshake')
        token = auth.get('token')
        if not isinstance(token, str) or not token or len(token) > 10000:
            raise ValueError('Invalid token')
        try:
            result = await asyncio.wait_for(asyncio.to_thread(supabase.auth.get_user, token), timeout=10)
            if not result.user:
                raise ValueError('Invalid token')
            user_id = str(result.user.id)
        except Exception:
            await ws.close(code=1008, reason='Sign in required')
            return
        rows = await rpc('reserve_live_session', {'p_user_id': user_id,
            'p_concurrent': max(1, min(10, int(os.getenv('LIVE_USER_CONCURRENCY', '2')))),
            'p_daily_seconds': max(1, int(os.getenv('LIVE_DAILY_SECONDS', '7200'))),
            'p_duration': max(1, min(3600, int(os.getenv('LIVE_MAX_SECONDS', '1800'))))})
        if not rows:
            await ws.close(code=1008, reason='Concurrent recording or daily preview limit reached')
            return
        session = rows[0]
        identity = {'p_id': session['id'], 'p_user_id': user_id}
        async def keep_alive():
            while not stopped.is_set():
                await asyncio.sleep(15)
                try:
                    if await rpc('heartbeat_live_session', identity) is not True:
                        stopped.set()
                        await ws.close(code=1008, reason='Preview session expired')
                        return
                except Exception:
                    stopped.set()
                    await ws.close(code=1011, reason='Preview session unavailable')
                    return
        heartbeat = asyncio.create_task(keep_alive())
        duration = int(session['reserved_seconds'])
        await ws.send_json({'type': 'ready', 'max_seconds': duration})
        started, previous = time.monotonic(), -100.0
        while not stopped.is_set():
            remaining = duration - (time.monotonic() - started)
            if remaining <= 0:
                break
            message = await asyncio.wait_for(ws.receive(), timeout=min(120, remaining))
            if message['type'] == 'websocket.disconnect':
                return
            payload = message.get('bytes')
            if not isinstance(payload, bytes) or not payload:
                raise ValueError('Binary audio required')
            if len(payload) > MAX_BYTES:
                await ws.close(code=1009, reason='Recording exceeds 25 MB')
                return
            if time.monotonic() - previous < 8:
                await ws.send_json({'type': 'error', 'message': 'Wait at least eight seconds between previews.'})
                continue
            previous = time.monotonic()
            try:
                # The decoder rejects audio longer than elapsed wall time plus container grace.
                allowed = min(duration, time.monotonic() - started + 20)
                result = await asyncio.wait_for(asyncio.to_thread(preview, payload, auth['format'], allowed, user_id),
                                                timeout=min(100, remaining))
                if not stopped.is_set():
                    await ws.send_json({'type': 'transcript', **result})
            except Exception:
                if not stopped.is_set():
                    await ws.send_json({'type': 'error', 'message': 'Live preview unavailable. You can still stop and save the recording for processing.'})
        await ws.close(code=1000, reason='Preview duration limit reached')
    except WebSocketDisconnect:
        pass
    except asyncio.TimeoutError:
        await ws.close(code=1000, reason='Preview session timed out')
    except (ValueError, KeyError, TypeError):
        await ws.close(code=1008, reason='Invalid live message')
    except Exception:
        # Never send exception text or authentication data over the socket.
        if not stopped.is_set():
            await ws.close(code=1011, reason='Live preview unavailable; stop and save locally')
    finally:
        stopped.set()
        if heartbeat:
            heartbeat.cancel()
            await asyncio.gather(heartbeat, return_exceptions=True)
        if session:
            try:
                await rpc('close_live_session', {'p_id': session['id'], 'p_user_id': user_id})
            except Exception:
                pass  # Reservation expires and is reconciled by the next admission.
