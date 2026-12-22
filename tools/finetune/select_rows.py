"""Fewer sorter rows for a training run: every row whose target is a sorter word or several words, and N per tool.

A sorter row reads the whole kept prompt (about 3,800 tokens), so all of app-sorter.jsonl is most
of a run's tokens. A tool's own requests are many near-alike sentences; the sorter's words and the
requests that ask several things are fewer and each counts.

    python3 -I select_rows.py SCHEMAS.json app-sorter.jsonl OUT.jsonl [--per-tool 18] [--seed 7] [--drop-words support,unsafe]
"""

import argparse
import json
import random


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('schemas')
    ap.add_argument('inp')
    ap.add_argument('out')
    ap.add_argument('--per-tool', type=int, default=18)
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--drop-words', default='', help='targets left out, e.g. support,unsafe: kept as the stock model replies (replay rows)')
    o = ap.parse_args()
    tools = {t['name'] for t in json.load(open(o.schemas))['tools']}
    rows = [json.loads(l) for l in open(o.inp, encoding='utf-8') if l.strip()]
    random.Random(o.seed).shuffle(rows)
    kept, per, drop = [], {}, set(filter(None, o.drop_words.split(',')))
    for r in rows:
        t = r['target']
        if t in drop:
            continue
        # Rows of the areas the stock model is weak in (synth.py's group) are all kept.
        if t in tools and not str(r.get('group', '')).startswith('weak'):
            if per.get(t, 0) >= o.per_tool:
                continue
            per[t] = per.get(t, 0) + 1
        kept.append(r)
    with open(o.out, 'w', encoding='utf-8') as f:
        for r in kept:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    print(f'{len(kept)} of {len(rows)} rows: {sum(per.values())} for {len(per)} tools, {len(kept) - sum(per.values())} others')


if __name__ == '__main__':
    main()
