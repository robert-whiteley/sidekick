"""Keeps the test sentences out of the training data.

The benches (bench/answers, bench/llm, bench/h2h) are how a tuned model is judged, so none of
their requests, nor a near copy of one, may be trained on. This reads every quoted string of
three words or more in those files, plus eval.json from export.ts, and drops a training row whose
request is the same after normalising (case, punctuation, digits) or shares most of its words
with one (word-set Jaccard at or over --jaccard, default 0.6).

    python3 -I leak_guard.py REPO_ROOT IN.jsonl OUT.jsonl [--eval eval.json] [--jaccard 0.6]

Never reads blind/: those cases stay unseen by this pipeline, so nothing here can copy them.
A path under blind/ given on the command line is refused.

Prints how many rows were dropped and the closest few, so a template too near a bench case can
be reworded at the source.
"""

import argparse
import json
import os
import re
import sys

SOURCES = ['bench/answers', 'bench/llm', 'bench/h2h', 'bench/research']
STRING = re.compile(r"'((?:[^'\\\n]|\\.){12,})'|\"((?:[^\"\\\n]|\\.){12,})\"|`([^`]{12,})`")


def norm(t):
    t = t.lower().replace('\u2019', "'")
    t = re.sub(r'\d+', '#', t)
    return ' '.join(re.findall(r"[a-z#']+|[^\x00-\x7f]+", t))


def words(t):
    return set(norm(t).split())


def held_sentences(root, eval_path):
    out = set()
    for rel in SOURCES:
        base = os.path.join(root, rel)
        for d, _, files in os.walk(base):
            if '/blind' in d.replace(os.sep, '/') or os.path.basename(d) == 'blind':
                continue
            for f in files:
                if not f.endswith(('.ts', '.json', '.py', '.jsonl')):
                    continue
                with open(os.path.join(d, f), encoding='utf-8', errors='ignore') as fh:
                    text = fh.read()
                for m in STRING.finditer(text):
                    s = next(g for g in m.groups() if g)
                    if len(s.split()) >= 3 and not s.startswith(('http', '/', '@')):
                        out.add(s)
    if eval_path:
        for c in json.load(open(eval_path)):
            out.add(c['q'])
            if c.get('prev'):
                out.add(c['prev']['q'])
    return out


def texts(row):
    """Every sentence of a row: its request first, then what a scenario says came before or waits."""
    out = [row['q']]
    for k in ('previous', 'card', 'heard'):
        for v in (row.get(k) or {}).values():
            if isinstance(v, str) and v not in ('owner', 'unknown', 'unsure'):
                out.append(v)
    out += [x['gist'] for x in row.get('referents') or []]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('root')
    ap.add_argument('inp')
    ap.add_argument('out')
    ap.add_argument('--eval')
    ap.add_argument('--jaccard', type=float, default=0.6)
    o = ap.parse_args()
    for p in (o.inp, o.out, o.eval or ''):
        if 'blind' in os.path.normpath(p).split(os.sep):
            sys.exit(f'refused: {p} is under blind/')
    held = held_sentences(o.root, o.eval)
    exact = {norm(s) for s in held}
    sets = [(words(s), s) for s in held]
    index = {}
    for i, (ws, _) in enumerate(sets):
        for w in ws:
            index.setdefault(w, []).append(i)
    kept, dropped = [], []
    def leak(q):
        """(score, the bench sentence) when q is one of the held-out sentences or near one, else None."""
        if norm(q) in exact:
            return 1.0, 'same'
        ws = words(q)
        best, near = 0.0, ''
        for i in {i for w in ws for i in index.get(w, [])}:
            hs, s = sets[i]
            j = len(ws & hs) / len(ws | hs)
            if j > best:
                best, near = j, s
        return (best, near) if best >= o.jaccard and len(ws) >= 3 else None

    for line in open(o.inp, encoding='utf-8'):
        row = json.loads(line)
        # The request, and every other sentence a scenario carries (scenarios.py: the exchange
        # before, a card's or a draft's words, a line heard, the things the chat dealt with).
        hit = next(((t, x) for t in texts(row) for x in [leak(t)] if x), None)
        if hit:
            dropped.append((hit[1][0], hit[0], hit[1][1]))
            continue
        kept.append(row)
    with open(o.out, 'w', encoding='utf-8') as f:
        for row in kept:
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
    print(f'{len(held)} held-out sentences; kept {len(kept)}, dropped {len(dropped)}')
    for j, q, near in sorted(dropped, reverse=True)[:8]:
        print(f'  {j:.2f}  {q!r}  ~  {near!r}')


if __name__ == '__main__':
    main()
