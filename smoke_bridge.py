"""Isolated, no external network or database. Real local models, stub cloud endpoints."""
import asyncio, tempfile, os, secrets, json, socket
from pathlib import Path
from unittest.mock import patch
import httpx, uvicorn
from websockets.asyncio.client import connect
from websockets.exceptions import InvalidStatus
import laptop_agent as agent
from packages.engine import bridge, provider, transcription, intelligence, qa


async def test(tmp):
    agent.root=tmp
    key=secrets.token_hex(32)
    (tmp/'test.key').write_text(key)
    os.environ.update(BRIDGE_KEY_FILE=str(tmp/'test.key'),LAPTOP_USER_ID='owner',
                      GEMINI_API_KEY='fixture',GROQ_API_KEY='fixture',GEMINI_MODEL='fixture',COPILOT_AI_MODE='cloud')
    import bridge_server as server
    sock=socket.socket()
    sock.bind(('127.0.0.1',0))
    port=sock.getsockname()[1]
    service=uvicorn.Server(uvicorn.Config(server.app,log_level='critical',access_log=False))
    run=asyncio.create_task(service.serve(sockets=[sock]))
    while not service.started:
        await asyncio.sleep(.05)
    ws_url=f'ws://127.0.0.1:{port}/compute/v1'
    headers={'Authorization':'Bearer '+key}
    original=httpx.Client
    def client(**kw):
        if kw.get('base_url')=='http://compute:8080':
            kw['base_url']=f'http://127.0.0.1:{port}'
        return original(**kw)
    try:
        try:
            async with connect(ws_url,proxy=None):
                raise AssertionError("unauthorized socket accepted")
        except InvalidStatus:
            print('unauthorized rejected')
        with patch.object(httpx,'Client',client), patch.object(provider,'_gemini',return_value='cloud') as gem, patch.object(transcription,'_groq',return_value=['cloud']) as groq:
            path='benchmark/beta0.wav'
            with bridge.meeting_scope('owner'):
                assert await asyncio.to_thread(transcription.transcribe_audio,path)==['cloud']
                async with connect(ws_url,additional_headers=headers,proxy=None) as ws:
                    job=asyncio.create_task(asyncio.to_thread(bridge.request,'audio',lambda:'fixture'))
                    await ws.recv()
                    await ws.close()
                    assert await job is None
                print('offline and mid-call disconnect recovered')
                async with connect(ws_url,additional_headers=headers,proxy=None) as ws:
                    runner=asyncio.create_task(agent.serve(ws))
                    with bridge.meeting_scope('other'):
                        assert await asyncio.to_thread(transcription.transcribe_audio,path)==['cloud']
                    segments=await asyncio.to_thread(transcription.transcribe_audio,path)
                    assert groq.call_count==2
                    for i,s in enumerate(segments):s['id']=str(i+1)
                    print('local ASR and account isolation passed',flush=True)
                    result=await asyncio.to_thread(intelligence.generate_intelligence,segments)
                    assert result['action_items']
                    answer=await asyncio.to_thread(qa.answer_question,'What was decided about the renewal?',segments)
                    assert answer['claims'] and not gem.called
                    print('local extraction and grounded answer passed')
                await runner
                await asyncio.sleep(.2)
                from types import SimpleNamespace
                conf=SimpleNamespace(response_json_schema={'title':'Answer'},system_instruction='test')
                assert await asyncio.to_thread(provider.generate,'test',conf)=='cloud'
                print('cloud stub after disconnect passed')
    finally:
        service.should_exit=True
        await run


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        asyncio.run(test(Path(tmp)))
