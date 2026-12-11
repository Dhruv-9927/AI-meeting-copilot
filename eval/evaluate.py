"""Offline scoring of human-annotated evaluation cases and saved predictions.

Task matching is exact after whitespace/case normalization. Citation scoring is
structural, not a measurement of whether a quote logically supports a claim.
"""
import argparse
import json
import re
from pathlib import Path


def words(text):
    return re.findall(r'\w+', text.casefold(), re.UNICODE)


def edit_distance(a, b):
    previous = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        current = [i]
        for j, y in enumerate(b, 1):
            current.append(min(current[-1] + 1, previous[j] + 1, previous[j-1] + (x != y)))
        previous = current
    return previous[-1]


def task_key(task):
    return tuple(' '.join(words(task.get(k) or '')) for k in ('text', 'owner_name', 'due_text'))


def score(reference, predictions):
    predicted = {row['id']: row for row in predictions}
    if len(predicted) != len(predictions) or set(predicted) != {r['id'] for r in reference}:
        raise ValueError('Predictions must contain exactly one result for each reference case')
    errors = tokens = correct = returned = expected = citations = valid = 0
    speaker_correct = speaker_total = 0
    latencies, costs = [], []
    for ref in reference:
        pred = predicted[ref['id']]
        rw, pw = words(ref['transcript']), words(pred['transcript'])
        errors += edit_distance(rw, pw)
        tokens += len(rw)
        rt = {task_key(t) for t in ref['tasks']}
        pt = {task_key(t) for t in pred['tasks']}
        correct += len(rt & pt)
        returned += len(pt)
        expected += len(rt)
        sources = {s['id']: s for s in ref['segments']}
        by_id = {s['id']: s for s in pred.get('segments', [])}
        for source in ref['segments']:
            if source.get('speaker_label') is not None:
                speaker_total += 1
                speaker_correct += by_id.get(source['id'], {}).get('speaker_label') == source['speaker_label']
        if pred.get('latency_seconds') is not None:
            latencies.append(pred['latency_seconds'])
        if pred.get('cost_usd') is not None:
            costs.append(pred['cost_usd'])
        for citation in pred.get('citations', []):
            citations += 1
            source = sources.get(citation['id'])
            valid += bool(source and abs(source['start_ms'] - citation['start_ms']) <= 500)
    return {'cases': len(reference), 'word_error_rate': errors / tokens if tokens else None,
            'task_exact_match_precision': correct / returned if returned else None,
            'task_exact_match_recall': correct / expected if expected else None,
            'citation_id_and_timestamp_correctness': valid / citations if citations else None,
            'aligned_segment_speaker_accuracy': speaker_correct / speaker_total if speaker_total else None,
            'mean_latency_seconds': sum(latencies) / len(latencies) if latencies else None,
            'mean_cost_usd_per_meeting': sum(costs) / len(costs) if costs else None,
            'note': 'Exact task match and structural citation checks; semantic correctness requires human review.'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--reference', default=str(Path(__file__).with_name('synthetic_reference.json')))
    parser.add_argument('--predictions', required=True)
    args = parser.parse_args()
    print(json.dumps(score(json.loads(Path(args.reference).read_text(encoding='utf-8-sig')),
                           json.loads(Path(args.predictions).read_text(encoding='utf-8-sig'))), indent=2))
