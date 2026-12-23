"""Replay rows from what replay.ts recorded: each pass's prompt with the stock model's reply as target.

    python3 -I replay_rows.py SCENARIOS.jsonl BENCH_DIR OUT.jsonl [--tokenizer DIR]

SCENARIOS.jsonl is scenarios.py's file after leak_guard.py; BENCH_DIR holds calls.json,
replies.json and flows.json. Each output line: {"id", "system", "prompt", "target", "pass", "group"}; group says what the
scenario was for (state, compound, care, plain, part: one part of a split request, or the flow).

The stock reply is the target (the tuned model should keep doing what stock does), except where
the scenario knows the right reply by construction:
  * the sorter's word for a request whose label is known (several words for several things);
  * a tool's arguments, when the scenario carries them and none is a clock-dependent date.
Where the known reply differs from what stock said, the passes that followed in that request
were asked on stock's reply, not the right one, so they are dropped.

A split is kept only when it gave as many parts as the request has things; then each part's
sorter word is known too. A reply that ran into its token limit is dropped (--tokenizer: a
Hugging Face tokenizer folder, to count exactly; without it, by characters).
"""

import argparse
import json
import re

PASSES = [
    ('You sort requests', 'sorter'),
    ("You pick the phone assistant's tool", 'fill'),
    ('You are Sidekick', 'chat'),
    ('You do not answer or carry out requests', 'split'),
    ('You do not answer requests. You only say whether a new request', 'reply'),
    ('A card on a phone', 'card'),
    ('You tell whether one message gives', 'asked'),
    ('You read one question sent to an assistant', 'premise'),
    ('You read a message that lists things', 'list'),
]
ISO = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$')
CONTEXT_FULL = '\u0001context-window-full'


def pass_of(system):
    for start, name in PASSES:
        if system.startswith(start):
            return name
    # Any other short pass: named by its opening words, so the counts show what was asked.
    return 'other: ' + ' '.join(system.split()[:7])


def first_json(text):
    m = re.search(r'\{[\s\S]*\}', text.replace('```json', '').replace('```', ''))
    try:
        return json.loads(m.group(0)) if m else None
    except ValueError:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('scenarios')
    ap.add_argument('dir')
    ap.add_argument('out')
    ap.add_argument('--tokenizer')
    o = ap.parse_args()
    calls = json.load(open(f'{o.dir}/calls.json'))
    replies = json.load(open(f'{o.dir}/replies.json'))
    flows = json.load(open(f'{o.dir}/flows.json'))
    tok = None
    if o.tokenizer:
        from transformers import AutoTokenizer
        tok = AutoTokenizer.from_pretrained(o.tokenizer)

    def cut_off(reply, limit):
        # A pass that is asked for a letter or a word has a limit of a few tokens and always fills it.
        if not limit or limit < 30:
            return False
        n = len(tok(reply, add_special_tokens=False)['input_ids']) if tok else len(reply) / 3.2
        return n >= limit - 1

    by_item = {}
    for key in calls:
        item, k = key.rsplit('#', 1)
        by_item.setdefault(item, []).append(int(k))
    rows, stats = [], {}

    def count(k):
        stats[k] = stats.get(k, 0) + 1

    STATE = ('previous', 'card', 'draftOpen', 'photo', 'file', 'heard', 'device', 'referents')
    group = {'now': 'plain'}

    def group_of(s):
        """What a scenario is for: a state of the app, several things at once, care, a plain request, or its flow."""
        if s['flow'] != 'decide':
            return s['flow']
        if any(s.get(k) for k in STATE):
            return 'state'
        if ',' in (s.get('label') or ''):
            return 'compound'
        return 'plain' if s.get('label') else 'care'

    def emit(item, upto=None, gold=None):
        """The item's calls in order, until [upto] (a call index, exclusive); gold: {call index: target}."""
        for k in sorted(by_item.get(item, [])):
            if upto is not None and k >= upto:
                break
            key = f'{item}#{k}'
            c, reply = calls[key], replies.get(key)
            if isinstance(reply, list):
                reply = reply[0]
            name = pass_of(c['system'])
            if gold and k in gold:
                rows.append({'id': key, 'system': c['system'], 'prompt': c['prompt'], 'target': gold[k], 'pass': name,
                             'group': 'part' if ':part' in item else group['now']})
                count(f'{name} (known)')
                continue
            if not reply or not reply.strip() or reply == CONTEXT_FULL:
                count('dropped: no reply')
                continue
            if cut_off(reply, c.get('max')):
                count(f'dropped: {name} ran into its token limit')
                continue
            rows.append({'id': key, 'system': c['system'], 'prompt': c['prompt'], 'target': reply.strip(), 'pass': name,
                         'group': 'part' if ':part' in item else group['now']})
            count(name)

    def sorter_call(item, q):
        """The index of the item's sorter call for the request itself, and what stock said."""
        for k in sorted(by_item.get(item, [])):
            c = calls[f'{item}#{k}']
            if pass_of(c['system']) == 'sorter' and c['prompt'].rstrip().endswith(q):
                r = replies.get(f'{item}#{k}') or ''
                return k, (r[0] if isinstance(r, list) else r).strip()
        return None, ''

    for line in open(o.scenarios, encoding='utf-8'):
        s = json.loads(line)
        item, flow = s['id'], flows.get(s['id']) or {}
        group['now'] = group_of(s)
        label = (s.get('label') or '').replace('do:', '')
        if s['flow'] != 'decide' or not label:
            emit(item)
            for extra in (f'{item}:split', *[f'{item}:part{i}' for i in range(8)]):
                emit(extra)
            continue
        k, said = sorter_call(item, s['q'])
        gold, upto = {}, None
        if k is not None:
            gold[k] = label
            agrees = said.lower().replace(' ', '') == label.replace(' ', '')
            count('sorter: stock agrees with the known word' if agrees else 'sorter: stock differs from the known word')
            if not agrees:
                upto = k + 1
        words = label.split(', ')
        parts = flow.get('parts') or []
        # The request's own argument step, when its arguments are known and hold no date worked out from a clock.
        args = s.get('args')
        if upto is None and args and len(words) == 1 and not any(isinstance(v, str) and ISO.match(v) for v in args.values()):
            fills = [i for i in sorted(by_item.get(item, [])) if pass_of(calls[f'{item}#{i}']['system']) == 'fill']
            if fills:
                gold[fills[0]] = json.dumps(args, ensure_ascii=False)
                said_args = first_json((replies.get(f'{item}#{fills[0]}') or ''))
                same = said_args == args
                count('fill: stock agrees with the known arguments' if same else 'fill: stock differs from the known arguments')
                if not same:
                    upto = fills[0] + 1
        emit(item, upto, gold)
        if len(words) > 1:
            if len(parts) == len(words):
                emit(f'{item}:split')
                for i, w in enumerate(words):
                    pk, psaid = sorter_call(f'{item}:part{i}', parts[i])
                    same = psaid.lower() == w
                    count('part sorter: stock agrees' if same else 'part sorter: stock differs')
                    emit(f'{item}:part{i}', None if same or pk is None else pk + 1, {pk: w} if pk is not None else None)
            else:
                count('dropped: split gave another number of parts')
        elif len(parts) <= 1:
            emit(f'{item}:split')  # one thing, and the split pass said so
        elif flow.get('split') is not None:
            count('dropped: one thing split into several')

    seen, out = set(), []
    for row in rows:
        key = (row['system'], row['prompt'])
        if key in seen:
            count('dropped: same prompt twice')
            continue
        seen.add(key)
        out.append(row)
    with open(o.out, 'w', encoding='utf-8') as f:
        for row in out:
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
    by = {}
    for row in out:
        by[row['pass']] = by.get(row['pass'], 0) + 1
    print(f'{len(out)} rows')
    for k, v in sorted(by.items(), key=lambda x: -x[1]):
        print(f'  {v:5d}  {k}')
    for k, v in sorted(stats.items()):
        if k.startswith(('dropped', 'sorter:', 'fill:', 'part sorter')):
            print(f'  [{v}] {k}')


if __name__ == '__main__':
    main()
