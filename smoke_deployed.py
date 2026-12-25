import json,time,sys,subprocess,secrets
from pathlib import Path
import httpx
import os
from websockets.sync.client import connect
base='https://copilot-agls2kgxgiirm.centralindia.cloudapp.azure.com'
origin='https://ai-meeting-copilot-l9on-1k44cdsag-booriboori1001-3961s-projects.vercel.app'
def run():
    email,pw=os.environ['COPILOT_TEST_EMAIL'],os.environ['COPILOT_TEST_PASSWORD']
    key=os.environ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY']
    c=httpx.Client(base_url=base,headers={'apikey':key,'Origin':origin},timeout=160,trust_env=False)
    auth=c.post('/auth/v1/token?grant_type=password',json=dict(email=email,password=pw))
    auth.raise_for_status()
    token=auth.json()['access_token']
    c.headers['Authorization']='Bearer '+token
    file=Path('benchmark/beta0.wav')
    if 'live' in sys.argv:
        media=subprocess.run(['ffmpeg','-v','error','-i',str(file),'-c:a','libopus','-f','webm','pipe:1'],capture_output=True,check=True).stdout
        with connect('wss://'+base[8:]+'/live',origin=origin,proxy=None) as ws:
            ws.send(json.dumps(dict(token=token,format='webm',consent=True)))
            assert json.loads(ws.recv(timeout=20))['type']=='ready'
            ws.send(media)
            msg=json.loads(ws.recv(timeout=100))
            print('live',msg['type'],len(msg.get('segments',[])),flush=True)
            assert msg.get('segments')
    start=time.monotonic()
    title='Hybrid synthetic '+secrets.token_hex(6)
    m=c.post('/meetings',json=dict(title=title,consent=True,extension='wav'))
    m.raise_for_status()
    path='/meetings/'+m.json()['id']
    try:
        c.post('/storage/v1/object/meeting-audio/'+m.json()['audio_path'],headers={'Content-Type':'audio/wav'},content=file.read_bytes()).raise_for_status()
        c.post(path+'/process').raise_for_status()
        for _ in range(120):
            x=c.get(path+'/export').json()
            if x.get('tasks'):break
            time.sleep(2)
        print('tasks',len(x.get('tasks',[])),'segments',len(x.get('segments',[])),'time',round(time.monotonic()-start,1),flush=True)
        assert x['tasks']
        t=time.monotonic()
        res=c.post('/ask',json=dict(meeting_id=m.json()['id'],question='What was decided about the renewal?'))
        res.raise_for_status()
        claims=res.json()['claims']
        print('answers',len(claims),'time',round(time.monotonic()-t,1))
        assert any('approv' in r['text'].lower() and 'renew' in r['text'].lower() for r in claims)
        assert all(r['sources'] and all(any(all(s[k]==a[k] for k in ['id','text','start_ms']) for a in x['segments']) for s in r['sources']) for r in claims)
        print('citation PASS')
    finally:
        c.delete(path).raise_for_status()
        assert c.get(path).status_code==404
        print('synthetic meeting deleted')
if __name__=='__main__':
    try:run()
    except Exception as e:
        import traceback
        print(type(e).__name__,[(Path(f.filename).name,f.lineno) for f in traceback.extract_tb(e.__traceback__)][-5:],getattr(getattr(e,'response',None),'status_code',None))
        sys.exit(1)
