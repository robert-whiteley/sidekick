#!/usr/bin/env python3
"""Wraps the blind bench's result.json (bench/llm/blind.ts) into the transcript the judge reads.

    python3 scripts/blind-transcript.py <result.json> <out.json> --round R --sha SHA [--run-url URL] [--trigger T] [--app NAME]

The transcript holds, per case, the turns (what was asked, the app's route, tool and arguments,
reply, seconds to the first output), model seconds and errors, plus the ids of cases skipped for needing a device. It holds
no case text beyond what the chat itself said, and no goals: the judge gets those from the cases.
"""
import argparse
import json
import time

p = argparse.ArgumentParser()
p.add_argument('result')
p.add_argument('out')
p.add_argument('--round', required=True)
p.add_argument('--sha', required=True)
p.add_argument('--run-url', default='')
p.add_argument('--trigger', default='')
p.add_argument('--app', default='sidekick')
a = p.parse_args()

res = json.load(open(a.result, encoding='utf8'))
cases = res['cases']
doc = {
    'schema': 1,
    'round': a.round,
    'sha': a.sha,
    'app': a.app,
    'engine': 'on-device model (Gemma 4 E2B) through the app\'s own chat code, tools simulated',
    'run_url': a.run_url,
    'trigger': a.trigger,
    'date': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
    'needs_device': [c['id'] for c in cases if c['status'] == 'skipped'],
    'counts': {s: sum(1 for c in cases if c['status'] == s) for s in ('ran', 'skipped', 'error', 'incomplete')},
    'cases': cases,
}
json.dump(doc, open(a.out, 'w', encoding='utf8'), indent=1, ensure_ascii=False)
print(f"{a.out}: {doc['counts']}")
