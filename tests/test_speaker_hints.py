import json
from apps.worker.speakers import label_segments

def label(bins, names=(), tab=True, mic=True):
    raw=json.dumps(dict(names=names,tab=tab,mic=mic,bins=bins)).encode()
    blob=b'\x1aE\xdf\xa3'+b'\xec'+(0x10000000+len(raw)+8).to_bytes(4,'big')+raw+len(raw).to_bytes(4,'big')+b'MCP1'
    rows=[dict(start_ms=0,end_ms=1000,speaker_label=None)]
    label_segments(blob,rows)
    return rows[0]['speaker_label']

def test_source_identity():
    assert label('11110')=='You (microphone)'
    assert label('22220')=='Meeting audio'
    assert label('22220',[(450,'Ananya')])=='Meet · Ananya'
    assert label('00000',tab=False)=='You (microphone)'

def test_uncertainty():
    assert label('11222') is None
    assert label('23332',[(400,'Priya')]) is None
    assert label('22222',[(400,'Priya'),(600,'Ajay')]) is None
    assert label('00000') is None
    assert label('22222',[(100,'<script>')])=='Meeting audio'

def test_ordinary_webm():
    row={'speaker_label':None}
    label_segments(b'not an extension capture',[row])
    assert row['speaker_label'] is None
