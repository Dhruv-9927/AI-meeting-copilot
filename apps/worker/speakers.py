"""Interpret optional, untrusted extension activity hints. Never match voiceprints."""
import json
import re


def label_segments(audio, segments):
    if not audio.startswith(b'\x1aE\xdf\xa3') or not audio.endswith(b'MCP1'):
        return
    n = int.from_bytes(audio[-8:-4], 'big')
    if not 0 < n <= 180000 or audio[-n-13:-n-8] != b'\xec' + (0x10000000+n+8).to_bytes(4, 'big'):
        return
    try:
        obj = json.loads(audio[-8-n:-8])
        bins = obj['bins']
        tab, mic = obj['tab'], obj['mic']
        if type(tab) is not bool or type(mic) is not bool or not (tab or mic):
            return
        if not re.fullmatch('[0-3]{0,9001}', bins):
            return
        if not isinstance(obj['names'],list) or len(obj['names'])>1500:
            return
        events = []
        for t, name in obj['names']:
            if type(t) is not int or not 0 <= t <= 1805000 or not isinstance(name,str):
                return
            name=' '.join(name.split())
            if re.fullmatch(r"[\w\u0900-\u097f .’'-]{1,70}",name) and name.casefold() not in ('you','me','unknown'):
                events.append((t,name))
    except (ValueError,TypeError,KeyError,RecursionError):
        return
    for row in segments:
        start,end = row['start_ms'],row['end_ms']
        portion=bins[max(0,start//200):(end+199)//200]
        if mic and not tab:
            row['speaker_label']='You (microphone)'
            continue
        if mic:
            own,remote,both=map(portion.count,'123')
            if (own and remote) or both or max(own,remote)<2:
                continue
            if own:
                row['speaker_label']='You (microphone)'
                continue
        names={name for t,name in events if start <= t <= end+900}
        if len(names)==1:
            row['speaker_label']='Meet · '+names.pop()
        elif not names:
            row['speaker_label']='Meeting audio'
