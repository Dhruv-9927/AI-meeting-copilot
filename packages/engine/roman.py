"""Offline Roman Hinglish for Hindi/English ASR. No translation or network calls."""
import re
import unicodedata

_WORD = re.compile(r"[\u0900-\u0963\u0971-\u097f]+")
_CONS = dict(zip("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहळ",
                 "k kh g gh ng ch chh j jh ny t th d dh n t th d dh n p ph b bh m y r l v sh sh s h l".split(), strict=True))
_NUKTA = dict(zip("कखगजडढफय", "q kh gh z r rh f y".split(), strict=True))
_SIGNS = dict(zip("ािीुूृेैोौॉॅ", "a i i u oo ri e ai o au o e".split(), strict=True))
_OTHER = dict(zip("अआइईउऊऋएऐओऔऑऍंँः", "a aa i ee u oo ri e ai o au o e n n h".split(), strict=True))
_PUNCT = str.maketrans("०१२३४५६७८९।॥", "0123456789..")
# Frequent spellings and unambiguous workplace loanwords.
_WORDS = {
    "है":"hai", "हैं":"hain", "हूँ":"hoon", "हूं":"hoon", "मैं":"main",
    "में":"mein", "नहीं":"nahi", "हमें":"humein", "ये":"ye", "यह":"yeh",
    "वह":"woh", "कब":"kab", "क्या":"kya", "क्यों":"kyun", "कुछ":"kuch",
    "चाहिए":"chahiye", "करना":"karna", "करनी":"karni", "करने":"karne",
    "करेंगे":"karenge", "सकते":"sakte", "मुझे":"mujhe",
    "रहे":"rahe", "रही":"rahi", "रहा":"raha", "बजे":"baje", "आज":"aaj", "काम":"kaam", "बात":"baat",
    "मीटिंग":"meeting", "मैसेज":"message", "मैसेजेस":"messages", "लिस्ट":"list",
    "डाउनलोड":"download", "रिकॉर्डिंग":"recording", "रिकार्डिंग":"recording",
    "बैकएंड":"backend", "फ्रंटएंड":"frontend", "डेडलाइन":"deadline",
    "टेस्टिंग":"testing", "प्रोजेक्ट":"project", "डैशबोर्ड":"dashboard",
    "कम्प्लीट":"complete", "कंप्लीट":"complete", "अपलोड":"upload",
    "एक्सटेंशन":"extension", "वेरिफाइड":"verified", "प्रीवियस":"previous",
}

def _word(match):
    word = unicodedata.normalize("NFD", match.group())
    if word in _WORDS:
        return _WORDS[word]
    result = []
    i = 0
    while i < len(word):
        char = word[i]
        i += 1
        if char in _CONS:
            sound = _CONS[char]
            if word[i:i+1] == "़":
                sound = _NUKTA.get(char, sound)
                i += 1
            result.append(sound)
            if i < len(word) and word[i] not in _SIGNS and word[i] != "्":
                result.append("a")
        elif char != "्":
            result.append(_SIGNS.get(char, _OTHER.get(char, char)))
    return "".join(result) or match.group()

def romanize(text):
    return _WORD.sub(_word, text.translate(_PUNCT))

def roman_segments(rows):
    return [dict(row, text=romanize(row["text"])) for row in rows]
