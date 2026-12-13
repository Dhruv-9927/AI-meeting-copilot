"""Offline script normalization, never used for live text or identity matching."""
import re
import unicodedata

CONSONANTS = dict(zip("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह",
                      "k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r l v sh sh s h".split(), strict=True))
VOWELS = dict(zip("अआइईउऊऋएऐओऔऑ", "a aa i ee u oo ri e ai o au o".split(), strict=True))
SIGNS = dict(zip("ािीुूृेैोौॉ", "aa i ee u oo ri e ai o au o".split(), strict=True))
NUKTA = {'क':'q','ख':'kh','ग':'g','ज':'z','ड':'r','ढ':'rh','फ':'f'}


def roman(word):
    chars = unicodedata.normalize('NFD', word.casefold())
    parts = []
    for i, ch in enumerate(chars):
        following = chars[i+1:i+2]
        if ch in CONSONANTS:
            letter = CONSONANTS[ch]
            if following == '़':
                letter = NUKTA.get(ch, letter)
                following = chars[i+2:i+3]
            parts.append(letter)
            if following and following not in SIGNS and following != '्':
                parts.append('a')
        elif ch in 'ंँ':
            parts.append('m' if following and following in 'पफबभम' else 'n')
        elif ch in '़्':
            continue
        elif ch.isdecimal():
            parts.append(str(unicodedata.decimal(ch)))
        else:
            parts.append(VOWELS.get(ch, SIGNS.get(ch, ch)))
    return ''.join(parts)


def normalized_words(text):
    tokens = re.findall(r'[\w\u0900-\u0963\u0966-\u097f]+', text.casefold())
    result = []
    for token in tokens:
        word = roman(token)
        if re.search(r'[\u0900-\u097f]', token):
            word = word.replace('aa','a').replace('ee','i').replace('oo','u')
            if token == 'में':
                word = 'mein'
        # Limit alternate spellings to a small closed set of Hindi function words.
        word = {'nahin':'nahi','naheen':'nahi','abhee':'abhi','karana':'karna',
                'haan':'han','kee':'ki','kaa':'ka',
                'bhee':'bhi','gayaa':'gaya',
                'huaa':'hua','nahii':'nahi'}.get(word, word)
        if word:
            result.append(word)
    return result
