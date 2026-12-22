"""The last check on the files a run trains on: no bench sentence as a request, and the row lengths.

    python3 -I check_rows.py REPO_ROOT OUT [--eval eval.json] [--tokenizer DIR] [--max-len 4096]

Reads OUT/sorter.jsonl, fill.jsonl and replay.jsonl. The request of each row (the last
"Request…:", "Question:" or "Message:" line of its prompt) is checked the way leak_guard.py
checks a made-up request; a row that fails is taken out of its file and counted. The rows were
made from guarded requests, so this finds only what was derived later: a part the split pass
wrote that happens to be a bench sentence.

With --tokenizer, the rows over --max-len tokens are counted (the trainer skips them).
"""

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import leak_guard  # noqa: E402

REQUEST = re.compile(r'(?:^|\n)(?:Request(?: \([^\n]*?\))?|Question(?: \(spoken\))?|Message|Reply): ?(.*)$')


def request_of(prompt):
    m = REQUEST.search(prompt.rstrip().rsplit('\nLetter:', 1)[0].rsplit('\nA or B?', 1)[0].rsplit('\nReply:', 1)[0])
    return m.group(1).strip().strip('"') if m else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('root')
    ap.add_argument('out')
    ap.add_argument('--eval')
    ap.add_argument('--jaccard', type=float, default=0.6)
    ap.add_argument('--tokenizer')
    ap.add_argument('--max-len', type=int, default=4096)
    o = ap.parse_args()
    held = leak_guard.held_sentences(o.root, o.eval)
    exact = {leak_guard.norm(s) for s in held}
    sets = [leak_guard.words(s) for s in held]
    index = {}
    for i, ws in enumerate(sets):
        for w in ws:
            index.setdefault(w, []).append(i)

    def leaks(q):
        if leak_guard.norm(q) in exact:
            return True
        ws = leak_guard.words(q)
        if len(ws) < 3:
            return False
        return any(len(ws & sets[i]) / len(ws | sets[i]) >= o.jaccard for i in {i for w in ws for i in index.get(w, [])})

    tok = None
    if o.tokenizer:
        from transformers import AutoTokenizer
        tok = AutoTokenizer.from_pretrained(o.tokenizer)
    cache = {}

    def ntok(t):
        if t not in cache:
            cache[t] = len(tok(t, add_special_tokens=False)['input_ids'])
        return cache[t]

    for name in ('sorter', 'fill', 'replay'):
        path = os.path.join(o.out, f'{name}.jsonl')
        rows = [json.loads(l) for l in open(path, encoding='utf-8') if l.strip()]
        kept, out, unread = [], [], 0
        for r in rows:
            q = request_of(r['prompt'])
            if q is None:
                unread += 1
            if q is not None and leaks(q):
                out.append(q)
            else:
                kept.append(r)
        with open(path, 'w', encoding='utf-8') as f:
            for r in kept:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')
        line = f'{name}: {len(kept)} rows kept, {len(out)} taken out as bench sentences, {unread} with no request line read'
        if tok:
            lens = sorted(ntok(r['system']) + ntok(r['prompt']) + ntok(r['target']) + 12 for r in kept)
            over = sum(1 for n in lens if n > o.max_len)
            line += f'; tokens median {lens[len(lens) // 2]}, max {lens[-1]}, total {sum(lens):,}, over {o.max_len}: {over}'
        print(line)
        for q in out[:6]:
            print(f'    out: {q!r}')


if __name__ == '__main__':
    main()
