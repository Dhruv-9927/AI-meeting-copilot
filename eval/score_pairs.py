"""Aggregate complete paired cohorts. Never print speech or individual IDs."""
import json, statistics, sys
from pathlib import Path
from evaluate import edit_distance
from hinglish import normalized_words

def read(path):
    return [json.loads(x) for x in Path(path).read_text(encoding='utf8').splitlines()]

def main(path,manifest=None):
    rows=read(path)
    if manifest:
        refs={r['id']:r for r in read(manifest)}
        if set(refs)!={r['id'] for r in rows}:raise ValueError('Missing cases')
        for r in rows:
            if r['group']=='mix':
                reference=normalized_words(refs[r['id']]['text'])
                r.update(normalized_edits=edit_distance(reference,normalized_words(r['text'])),normalized_n=len(reference))
    if not rows or any('error' in r for r in rows):raise ValueError('Incomplete run')
    keys={(r['id'],r['variant']) for r in rows}
    if len(keys)!=len(rows):raise ValueError('Duplicate measurement')
    for group in sorted({r['group'] for r in rows}):
        subset=[r for r in rows if r['group']==group]
        ids={r['id']:r['sha256'] for r in subset}
        for variant in sorted({r['variant'] for r in subset}):
            data=[r for r in subset if r['variant']==variant]
            if ids!={r['id']:r['sha256'] for r in data}:raise ValueError('Unpaired audio')
            print(group,variant,'n',len(data),'WER%',round(100*sum(r['edits'] for r in data)/sum(r['n'] for r in data),2),
                  'normalized%',round(100*sum(r.get('normalized_edits',r['edits']) for r in data)/sum(r.get('normalized_n',r['n']) for r in data),2) if group!='mix' or all('normalized_n' in r for r in data) else 'unscored',
                  'median_s',round(statistics.median(r['latency'] for r in data),3),
                  'USD',round(sum(r['usd'] for r in data),6),
                  {k:(sum(r[k] is True for r in data),sum(r[k] is not None for r in data)) for k in ['name','term']})

if __name__=='__main__':main(*sys.argv[1:])
