"""Benchmark saved, synthetic beta fixtures without calling paid services."""
import os, json, hashlib, time, re, sys
from pathlib import Path
os.environ['COPILOT_AI_MODE']='local'
os.environ['HF_HUB_OFFLINE']='1'
import subprocess,io
from packages.engine.local_ai import transcribe_local
from packages.engine.intelligence import generate_intelligence
from packages.engine.qa import answer_question
from eval.evaluate import edit_distance
from eval.hinglish import normalized_words

def words(t):
    return re.findall(r"[\w\u0900-\u097f]+", t.casefold())

def rows(file):
    return [json.loads(line) for line in Path(file).read_text(encoding='utf8').splitlines()]

def run():
    media=Path(sys.argv[1])
    asr={r['id']:r for r in rows(media/'asr.jsonl') if r['variant']=='v3-auto'}
    cloud={r['id']:r for r in rows(media/'final.jsonl')}
    with open(sys.argv[2], 'x',encoding='utf8') as out:
        for case in rows('eval/beta.jsonl'):
            k=case['id']
            wav=media/case['file']
            audio=subprocess.run(["ffmpeg","-v","error","-protocol_whitelist","file,pipe","-f","wav","-i",str(wav),"-ac","1","-ar","16000","-b:a","64k","-f","mp3","pipe:1"],capture_output=True,check=True,timeout=120).stdout
            assert case['synthetic'] and hashlib.sha256(audio).hexdigest()==asr[k]['sha256']
            t=time.perf_counter()
            segments=transcribe_local(io.BytesIO(audio))
            for i,s in enumerate(segments): s['id']=str(i+1)
            text=' '.join(s['text'] for s in segments)
            row=dict(id=k,group=case['group'],asr=time.perf_counter()-t,text=text,
                     cloud_asr=asr[k]['latency'],cloud_extract=cloud[k].get('extract'),cloud_qa=cloud[k].get('qa'),
                     cloud_tasks=cloud[k].get('tasks'),owner=case['owner'])
            for label,func in [('raw',words),('norm',normalized_words if case['group']=='mix' else words)]:
                ref=func(case['text'])
                row[label]=[len(ref),edit_distance(ref,func(asr[k]['text'])),edit_distance(ref,func(text))]
            for op in ('extract','qa'):
                t=time.perf_counter()
                try:
                    if op=='extract':
                        result=generate_intelligence(segments)
                        row['tasks']=[[r['text'],r['owner_name']] for r in result['action_items']]
                    else:
                        row['claims']=[c['text'] for c in answer_question(case['question'],segments)['claims']]
                except Exception as e:
                    row[op+'_error']=type(e).__name__
                row[op]=time.perf_counter()-t
            print(json.dumps(row),file=out,flush=True)
            print(k,row.get('extract_error'),row.get('qa_error'),flush=True)

if __name__=='__main__': run()
