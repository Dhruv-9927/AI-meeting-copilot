import pytest
from eval.evaluate import score

def test_metrics_penalize_wrong_words_tasks_and_timestamps():
    reference=[{'id':'a','transcript':'Asha owns launch','tasks':[{'text':'Send plan','owner_name':'Asha'}],
                'segments':[{'id':'s','start_ms':1000}]}]
    predictions=[{'id':'a','transcript':'Rohan owns launch','tasks':[{'text':'Send plan','owner_name':'Rohan'}],
                  'citations':[{'id':'s','start_ms':5000}]}]
    result=score(reference,predictions)
    assert result['word_error_rate']==pytest.approx(1/3)
    assert result['task_exact_match_precision']==0
    assert result['task_exact_match_recall']==0
    assert result['citation_id_and_timestamp_correctness']==0

def test_missing_evaluation_cases_are_rejected():
    with pytest.raises(ValueError):
        score([{'id':'a'}],[])
