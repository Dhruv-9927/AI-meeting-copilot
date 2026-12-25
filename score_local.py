import json, statistics,sys
from pathlib import Path

rows=[json.loads(line) for line in Path(sys.argv[1]).read_text(encoding="utf8").splitlines()]
if len(rows)!=6 or any(r.get("extract_error") or r.get("qa_error") for r in rows):
    raise SystemExit("Missing or failed samples")
print("# Local AI results\n")
print("Six synthetic clips, paired with saved cloud predictions. Two per language group. Lower WER is better.\n")
print("| Group | Reference words | Cloud raw WER | Local raw WER | Cloud normalized WER | Local normalized WER |")
print("|---|---:|---:|---:|---:|---:|")
for group,name in [('en','English'),('in','Indian English'),('mix','Hinglish')]:
    rr=[r for r in rows if r['group']==group]
    assert len(rr)==2
    print('|',name,'|',sum(r['raw'][0] for r in rr),'|',end='')
    for key in ('raw','norm'):
        for i in (1,2):
            print(f" {sum(r[key][i] for r in rr)/sum(r[key][0] for r in rr):.2%} |",end='')
    print()
print("\nMedian elapsed seconds. Model startup excluded for Ollama. Some local runs shared compute with other tests. Cloud measurements are historical.\n")
print("| Operation | Cloud | Local |\n|---|---:|---:|")
for k in ('asr','extract','qa'):
    print(f"| {k} | {statistics.median(r['cloud_'+k] for r in rows):.2f} | {statistics.median(r[k] for r in rows):.2f} |")
print("\nExpected owner found among predicted tasks. This does not measure task correctness or false positives.\n")
for k in ('cloud_tasks','tasks'):
    print('-',k,sum(any(o==r['owner'] for t,o in r[k]) for r in rows),'/ 6')
print("\n## Local answers\n")
for r in rows:
    print('-',r['id'],' / ',' '.join(r['claims']) or 'Abstained')
print("\nThese fixtures were used for prompt tuning. Human speech, longer meetings and genuine multi-speaker accuracy remain untested. Verify all proposed tasks. Synthetic Hinglish produced mistranscriptions and unsupported tasks.")
