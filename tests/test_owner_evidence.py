import pytest
from packages.engine.intelligence import OwnerEvidence, supported_owner


def check(name, text, quote=None, basis='named', speaker=None):
    task = OwnerEvidence(text='Prepare budget', owner_name=name, due_text=None,
                         evidence_segment_ids=['a'], needs_review=True,
                         ownership=basis, owner_quote=quote or text)
    return supported_owner(task, [{'id':'a', 'text':text, 'speaker_label':speaker}])


@pytest.mark.parametrize('name,text', [
    ('Divya','Please send the budget to Divya.'),
    ('Divya','Maybe Divya will prepare it.'),
    ('Divya','Divya or Paul will prepare the budget.'),
    ('Divya','Can Divya prepare it?'),
    ('Divya','Divya ko inform karna.'),
    ('Divya','Divya will not prepare it.'),
    ('Dev','Devika will prepare the budget.'),
    ('Divya','Priya will prepare the budget.'),
    ('Divya','Divya asked about the budget.'),
    ('Divya','Divya might own this.'),
    ('Divya','Divya'),
])
def test_no_unsupported_assignment(name,text):
    assert check(name,text) is None


def test_explicit_and_ambiguous():
    assert check('Salim Agle', 'Salim Agle week से काम करेगा') is None
    assert check('Meera Rao', 'Meera Rao काम करेंगी', speaker='Meera Rao') == 'Meera Rao'
    assert check('Meera Rao','Budget assigned to Meera Rao.') == 'Meera Rao'
    assert check('Divya','Divya will prepare the budget.') == 'Divya'
    assert check('Kabir','Kabir kal budget banayega.') == 'Kabir'
    assert check('Divya','Divya will prepare it.',basis='uncertain') is None
    assert check('Divya','Divya will prepare it.',quote='Divya owns this') is None
    assert check('Divya','I will prepare it.',basis='self',speaker='Divya') == 'Divya'
    assert check('Divya','I will prepare it.',basis='self',speaker='Speaker 1') is None
    assert check('Speaker 1','I will prepare it.',basis='self',speaker='Speaker 1') is None
    assert check('Divya','Someone else agreed.',quote='Divya will prepare it.') is None
