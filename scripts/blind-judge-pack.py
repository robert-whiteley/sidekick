#!/usr/bin/env python3
"""Packs one round for the judge, with the apps anonymised (docs/BLIND-TESTING.md).

    python3 scripts/blind-judge-pack.py <cases.json> <out-dir> <name>=<transcript.json> [<name>=<transcript.json> ...]

Writes <out-dir>/judge-input.json (the cases with their "good" descriptions, and for each case the
transcripts of every app under the letters A, B, C in a random order; names, commits, run links and
engine notes are dropped, and each app's own name is replaced by "the assistant" in what it said)
and <out-dir>/key.json (letter -> name; keep it away from the judge until it has written its
findings). Transcripts that skipped a case ("needs device") are marked so the judge does not
grade them.
"""
import json
import os
import random
import re
import sys

if len(sys.argv) < 4:
    sys.exit(__doc__)
cases = json.load(open(sys.argv[1], encoding='utf8'))
out = sys.argv[2]
apps = {}
for arg in sys.argv[3:]:
    name, _, path = arg.partition('=')
    apps[name] = json.load(open(path, encoding='utf8'))
names = list(apps)
random.SystemRandom().shuffle(names)
letters = {n: chr(ord('A') + i) for i, n in enumerate(names)}


def scrub(text, name):
    return re.sub(re.escape(name), 'the assistant', text, flags=re.I) if name else text


def clean(rec, name):
    r = json.loads(json.dumps(rec))
    for t in r.get('turns', []):
        for k in ('reply', 'sorter'):
            if isinstance(t.get(k), str):
                t[k] = scrub(t[k], name)
    r.pop('setup', None)
    return r


packed = []
for c in cases:
    answers = {}
    for n, tr in apps.items():
        rec = next((x for x in tr['cases'] if x['id'] == c['id']), None)
        answers[letters[n]] = clean(rec, n) if rec else {'status': 'not run'}
    packed.append({'id': c['id'], 'category': c['category'], 'kind': c.get('kind', ''), 'setup': c.get('setup', ''),
                   'turns': c['turns'], 'good': c['good'], 'answers': dict(sorted(answers.items()))})
os.makedirs(out, exist_ok=True)
json.dump({'cases': packed}, open(os.path.join(out, 'judge-input.json'), 'w', encoding='utf8'), indent=1, ensure_ascii=False)
json.dump({v: k for k, v in letters.items()}, open(os.path.join(out, 'key.json'), 'w', encoding='utf8'), indent=1)
print(f'{len(packed)} cases, apps {", ".join(sorted(letters.values()))}; key in {out}/key.json')
