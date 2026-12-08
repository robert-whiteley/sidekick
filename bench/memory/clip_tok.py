"""OpenAI CLIP's byte-level BPE (MIT), the same rules as src/memory/clip-bpe.ts, for TinyCLIP's questions."""
import re
def _b2u():
    bs = list(range(33, 127)) + list(range(161, 173)) + list(range(174, 256)); cs = bs[:]; n = 0
    for b in range(256):
        if b not in bs: bs.append(b); cs.append(256 + n); n += 1
    return dict(zip(bs, map(chr, cs)))
class ClipTokenizer:
    def __init__(self, merges_path):
        lines = open(merges_path, encoding='utf8').read().split('\n')[1:49152 - 256 - 2 + 1]
        self.b2u = _b2u(); vocab = list(self.b2u.values()); vocab += [v + '</w>' for v in vocab]
        merges = [tuple(l.split()) for l in lines]
        for m in merges: vocab.append(''.join(m))
        vocab += ['<|startoftext|>', '<|endoftext|>']
        self.enc = {t: i for i, t in enumerate(vocab)}; self.ranks = {m: i for i, m in enumerate(merges)}; self.cache = {}
        self.pat = re.compile(r"<\|startoftext\|>|<\|endoftext\|>|'s|'t|'re|'ve|'m|'ll|'d|[^\W\d_]+|\d|[^\s\w]+", re.I)
    def _bpe(self, tok):
        if tok in self.cache: return self.cache[tok]
        word = tuple(tok[:-1]) + (tok[-1] + '</w>',)
        while len(word) > 1:
            pairs = {(word[i], word[i + 1]) for i in range(len(word) - 1)}
            best = min(pairs, key=lambda p: self.ranks.get(p, 1e9))
            if best not in self.ranks: break
            out = []; i = 0
            while i < len(word):
                if i < len(word) - 1 and (word[i], word[i + 1]) == best: out.append(word[i] + word[i + 1]); i += 2
                else: out.append(word[i]); i += 1
            word = tuple(out)
        self.cache[tok] = word; return word
    def ids(self, text, ctx=77):
        text = re.sub(r'\s+', ' ', text).strip().lower(); ids = [49406]
        for t in self.pat.findall(text):
            t = ''.join(self.b2u[b] for b in t.encode('utf8'))
            ids += [self.enc[p] for p in self._bpe(t)]
        ids = ids[:ctx - 1] + [49407]
        return ids + [0] * (ctx - len(ids))
