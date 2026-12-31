import unittest
from packages.engine.roman import romanize, roman_segments

class TestRoman(unittest.TestCase):
    def test_english(self):
        text = "Let's review the API at 5:30. v2.0"
        self.assertEqual(romanize(text), text)

    def test_mixed(self):
        self.assertEqual(romanize("Dhruv, कल तक backend complete कर देना।"),
                         "Dhruv, kal tak backend complete kar dena.")

    def test_hindi(self):
        self.assertEqual(romanize("हमें आज काम करना है।"), "humein aaj kaam karna hai.")

    def test_terms(self):
        self.assertEqual(romanize("मीटिंग रिकॉर्डिंग डाउनलोड २"), "meeting recording download 2")

    def test_metadata(self):
        original = dict(text="नहीं", start_ms=13000, end_ms=28000, speaker_label="You")
        result = roman_segments([original])
        self.assertEqual(result, [dict(original, text="nahi")])
        self.assertEqual(original["text"], "नहीं")
        self.assertEqual(roman_segments(result), result)
