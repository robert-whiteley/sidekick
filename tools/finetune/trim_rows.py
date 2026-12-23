"""Fits an epoch into a token budget, keeping what a run most needs.

    python3 -I trim_rows.py OUT --budget-tokens 12000000 [--tokenizer DIR] [--seed 7]

Reads OUT/sorter.jsonl, fill.jsonl and replay.jsonl; writes OUT/trim/ with the same three names.
Always kept: every replay row but the sorter's on a plain request or on one part of a split
request (so all the rows on requests that ask several things, on a state of the app, on care, and
every other pass), every sorter row whose target is not one tool's name, and every sorter row of the areas
the stock model is weak in (synth.py marks them with a group that starts with "weak"). Taken out, in this
order, until the budget fits:
  1. replay sorter rows on plain requests and parts (the sorter file has the same kind);
  2. sorter rows of a tool, evenly, down to --min-per-tool (6);
  3. argument rows, a random share, down to --min-fill (half);
  4. sorter rows of a tool again, down to --last-per-tool (3).
Tokens are counted with --tokenizer, or estimated from characters (3.9 a token).
"""

import argparse
import json
import os
import random


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--budget-tokens', type=int, required=True)
    ap.add_argument('--tokenizer')
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--min-per-tool', type=int, default=6)
    ap.add_argument('--min-fill', type=float, default=0.5)
    ap.add_argument('--last-per-tool', type=int, default=3)
    o = ap.parse_args()
    tok, cache = None, {}
    if o.tokenizer:
        from transformers import AutoTokenizer
        tok = AutoTokenizer.from_pretrained(o.tokenizer)

    def ntok(t):
        if t not in cache:
            cache[t] = len(tok(t, add_special_tokens=False)['input_ids']) if tok else int(len(t) / 3.9)
        return cache[t]

    def size(r):
        return ntok(r['system']) + ntok(r['prompt']) + ntok(r['target']) + 12

    def load(name):
        rows = [json.loads(l) for l in open(os.path.join(o.out, f'{name}.jsonl'), encoding='utf-8') if l.strip()]
        random.Random(o.seed).shuffle(rows)
        return rows

    sorter, fill, replay = load('sorter'), load('fill'), load('replay')
    tools = {t['name'] for t in json.load(open(os.path.join(o.out, 'schemas.json')))['tools']}
    loose = [r for r in replay if r['pass'] == 'sorter' and r.get('group') in ('plain', 'part')]
    replay_kept = [r for r in replay if not (r['pass'] == 'sorter' and r.get('group') in ('plain', 'part'))]
    weak = lambda r: str(r.get('group', '')).startswith('weak')  # noqa: E731
    words = [r for r in sorter if r['target'] not in tools or weak(r)]
    by_tool = {}
    for r in sorter:
        if r['target'] in tools and not weak(r):
            by_tool.setdefault(r['target'], []).append(r)
    total = lambda *xs: sum(size(r) for x in xs for r in x)  # noqa: E731
    fixed = total(replay_kept, words)
    per = max(len(v) for v in by_tool.values())
    tool_rows = lambda n: [r for v in by_tool.values() for r in v[:n]]  # noqa: E731
    share = 1.0
    fill_rows = lambda f: fill[:int(len(fill) * f)]  # noqa: E731
    # 1. the loose replay sorter rows, as many as still fit
    room = o.budget_tokens - fixed - total(tool_rows(per), fill)
    kept_loose = []
    for r in loose:
        if size(r) <= room:
            kept_loose.append(r)
            room -= size(r)
    # 2. fewer sorter rows a tool, 3. fewer argument rows
    while fixed + total(kept_loose, tool_rows(per), fill_rows(share)) > o.budget_tokens:
        if per > o.min_per_tool:
            per -= 1
        elif share > o.min_fill:
            share = round(share - 0.05, 2)
        elif per > o.last_per_tool:
            per -= 1
        else:
            break
    out = {'sorter': words + tool_rows(per), 'fill': fill_rows(share), 'replay': replay_kept + kept_loose}
    os.makedirs(os.path.join(o.out, 'trim'), exist_ok=True)
    for name, rows in out.items():
        with open(os.path.join(o.out, 'trim', f'{name}.jsonl'), 'w', encoding='utf-8') as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')
        print(f'{name}: {len(rows)} rows, {total(rows):,} tokens')
    n = total(*out.values())
    print(f'total {n:,} tokens for a budget of {o.budget_tokens:,}' + ('' if n <= o.budget_tokens else ': STILL OVER, lower the floors')
          + f'; {per} sorter rows a tool, {int(share * 100)}% of the argument rows, {len(kept_loose)} of {len(loose)} plain replay sorter rows')


if __name__ == '__main__':
    main()
