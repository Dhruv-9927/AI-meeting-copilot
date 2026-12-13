"""Measure extraction and Q&A on explicitly authorized saved ASR results."""
import json, time, sys, uuid, logging, os
from pathlib import Path
from packages.engine import intelligence, qa, provider

def run():
    logging.disable(logging.WARNING)
    human='--send-consented' in sys.argv
    manifest=Path(sys.argv[4]) if human else Path('eval/beta.jsonl')
    cases={r['id']:r for r in map(json.loads,manifest.read_text(encoding='utf8').splitlines())}
    if not all(r.get('consent_gemini' if human else 'synthetic') is True for r in cases.values()):
        raise SystemExit('Missing Gemini consent')
    calls=[]
    last_call=None
    pause=0
    def measured(*args,**kwargs):
        nonlocal last_call,pause
        if last_call is not None:
            delay=max(0,7-(time.perf_counter()-last_call))
            time.sleep(delay)
            pause+=delay
        last_call=time.perf_counter()
        reply=provider.generate(*args,**kwargs)
        usage=reply.usage_metadata
        calls.append([reply.model_version,usage.prompt_token_count,usage.total_token_count-usage.prompt_token_count])
        return reply
    intelligence.generate=qa.generate=measured
    with open(sys.argv[2],'x',encoding='utf8') as out:
        for r in map(json.loads,Path(sys.argv[1]).read_text(encoding='utf8').splitlines()):
            if r['variant']!=os.getenv('EVAL_VARIANT','v3-auto'):continue
            if os.getenv('EVAL_IDS') and r['id'] not in os.environ['EVAL_IDS'].split(','):continue
            case=cases[r['id']]
            if human and (r.get('consent_gemini') is not True or r.get('synthetic') is not False):
                raise SystemExit('Input is missing separate transcript consent')
            evidence=[dict(id=str(uuid.uuid5(uuid.NAMESPACE_URL,r['id'])),text=r['text'],start_ms=0,end_ms=0,timestamp_verified=False)]
            data={'id':r['id'],'calls':calls,'variant':r['variant'],'sha256':r['sha256']}
            calls.clear()
            try:
                t=time.perf_counter()-pause
                result=intelligence.generate_intelligence(evidence)
                data.update(extract=time.perf_counter()-pause-t,tasks=[(x['text'],x['owner_name']) for x in result['action_items']])
                t=time.perf_counter()-pause
                answer=qa.answer_question(case['question'],evidence)
                data.update(qa=time.perf_counter()-pause-t,claims=[x['text'] for x in answer['claims']])
            except Exception as e:
                data['error']=type(e).__name__
            print(json.dumps(data),file=out,flush=True)
            print(r['id'],data.get('error','ok'),flush=True)
            if 'error' in data:raise SystemExit(1)
if __name__=='__main__':
    if not (len(sys.argv)==4 and sys.argv[3]=='--send-synthetic' or
            len(sys.argv)==5 and sys.argv[3]=='--send-consented'):
        raise SystemExit('Use ASR.jsonl OUT.jsonl --send-synthetic or --send-consented MANIFEST.jsonl')
    run()
