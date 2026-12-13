"""Explicitly opted-in, single-channel WAV evaluation. No DB or meeting API."""
import argparse, hashlib, json, os, re, subprocess, time, wave
from pathlib import Path
from evaluate import edit_distance
from hinglish import normalized_words
from groq import Groq

def words(s):
    return re.findall(r"[\w\u0900-\u097f]+", s.casefold())

def contains(text, label):
    return ' '+' '.join(words(label))+' ' in ' '+' '.join(words(text))+' '

def variants(group, glossary):
    yield 'v3-auto', {}
    yield 'turbo-auto', {'model':'whisper-large-v3-turbo'}
    yield 'v3-en', {'language':'en'}
    yield 'v3-context', {'prompt':glossary}
    if group == 'mix':
        yield 'v3-hi', {'language':'hi'}

def main():
    parser=argparse.ArgumentParser()
    for name in ['manifest','media','output','glossary']:
        parser.add_argument(name,type=Path)
    parser.add_argument('--send-consented',action='store_true',required=True)
    args=parser.parse_args()
    cases=[json.loads(line) for line in args.manifest.read_text(encoding='utf8').splitlines() if line.strip()]
    if len({r['id'] for r in cases})!=len(cases): raise ValueError('Duplicate IDs')
    glossary=args.glossary.read_text(encoding='utf8').strip()
    if not 0<len(glossary)<600: raise ValueError('Use a short independent glossary')
    for r in cases:
        path=(args.media/r['file']).resolve()
        if not path.is_relative_to(args.media.resolve()) or path.suffix.lower()!='.wav':
            raise ValueError('Expected WAV under media root')
        if r.get('synthetic') is not True and r.get('consent_groq') is not True:
            raise ValueError('Provider consent missing')
        if not words(r['text']) or r['group'] not in ('en','in','mix'): raise ValueError('Invalid reference')
        r['path']=path
    with Groq(timeout=60,max_retries=0) as client,args.output.open('x',encoding='utf8') as out:
        for r in cases:
            with wave.open(str(r['path'])) as w: seconds=w.getnframes()/w.getframerate()
            audio=subprocess.run(['ffmpeg','-v','error','-protocol_whitelist','file,pipe','-f','wav','-i',str(r['path']),'-ac','1','-ar','16000','-b:a','64k','-f','mp3','pipe:1'],capture_output=True,check=True,timeout=120).stdout
            for variant,opts in variants(r['group'],glossary):
                model=opts.pop('model','whisper-large-v3')
                start=time.perf_counter()
                row=dict(id=r['id'],group=r['group'],variant=variant,sha256=hashlib.sha256(audio).hexdigest(),seconds=seconds)
                row.update(synthetic=r.get('synthetic') is True,consent_gemini=r.get('consent_gemini') is True)
                try:
                    result=client.audio.transcriptions.create(file=('audio.mp3',audio),model=model,temperature=0,response_format='verbose_json',timestamp_granularities=['segment'],**opts)
                    text=' '.join(s['text'].strip() for s in result.model_dump()['segments'])
                    ref=words(r['text'])
                    normalized = normalized_words if r['group']=='mix' else words
                    canonical = normalized(r['text'])
                    row.update(normalized_edits=edit_distance(canonical,normalized(text)),normalized_n=len(canonical))
                    row.update(latency=time.perf_counter()-start,language=result.language,text=text,edits=edit_distance(ref,words(text)),n=len(ref),name=contains(text,r['owner']) if r.get('owner') else None,term=contains(text,r['term']) if r.get('term') else None,usd=max(10,seconds)*(.04 if 'turbo' in model else .111)/3600)
                except Exception as exc:
                    row['error']=type(exc).__name__
                print(json.dumps(row),file=out,flush=True)
                print(r['id'],variant,row.get('error','ok'),flush=True)
                if 'error' in row:raise SystemExit(1)

if __name__=='__main__':
    main()
