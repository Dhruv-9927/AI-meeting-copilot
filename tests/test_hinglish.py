from eval.hinglish import normalized_words as norm


def test_mixed_scripts_and_numbers():
    assert norm("अभी नहीं, करना है। १२ API") == norm("abhi nahi karna hai 12 API")
    assert norm("नेहा कल तक करेगी") == norm("Neha kal tak karegi")
    assert norm("मैं टीम में") == norm("main tim mein")


def test_do_not_repair_errors_or_merge_names():
    assert norm("Rohan Kaltaq") != norm("Rohan kal tak")
    assert norm("KVIC") != norm("KYC")
    assert norm("Friday") != norm("Thursday")
    assert norm("No owner") != norm("owner")
    assert norm("अमन") != norm("अमित")
