"""The app's sorter pass on the laptop (LiteRT-LM CPU, the app's Gemma file), classify only.
Usage: decide_eval.py model dump.json runs mode [system_override.txt]
mode: default (the model's own sampler, as the app) or greedy (top_k=1).
Prints per-run score and the items whose pick changes between runs."""
import json, sys, re, time
from collections import Counter, defaultdict
import litert_lm

model, dump, runs, mode = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
d = json.load(open(dump))
system = open(sys.argv[5]).read() if len(sys.argv) > 5 else d['system']
tools = set(d['tools'])
import os
if os.environ.get('ONLY'):
    keep = os.environ['ONLY'].split(',')
    d['items'] = [x for x in d['items'] if x['id'] in keep]


def parse(text):
    m = re.search(r'[a-z_]+', text.strip(), re.I)
    w = m.group(0).lower() if m else ''
    if w == 'lookup' or w == 'news': return 'lookup'
    if w in ('memory', 'memory_search'): return 'answer'
    if w in tools: return 'do:' + w
    inside = sorted([t for t in tools if len(w.split('_')) > 1 and t in w], key=len, reverse=True)
    if inside: return 'do:' + inside[0]
    return 'answer'


litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
eng = litert_lm.Engine(model, backend=litert_lm.interfaces.CPU(thread_count=8), max_num_tokens=2048)
sampler = litert_lm.SamplerConfig(top_k=1, top_p=1.0, temperature=1.0) if mode == 'greedy' else None
picks = defaultdict(list)
for r in range(runs):
    ok = 0
    t0 = time.time()
    for it in d['items']:
        conv = eng.create_conversation(system_message=system, max_output_tokens=5, sampler_config=sampler)
        msg = conv.send_message(it['prompt'])
        conv.close()
        text = ''.join(p.get('text', '') for p in msg['content']) if isinstance(msg, dict) else str(msg)
        got = parse(text)
        picks[it['id']].append(got)
        ok += got in it['want']
    print(f'run {r}: {ok}/{len(d["items"])}  {time.time()-t0:.0f} s', flush=True)
out = {k: v for k, v in picks.items()}
json.dump(out, open(dump.replace('.json', f'-{mode}-picks.json'), 'w'))
want = {it['id']: it['want'] for it in d['items']}
for k, v in picks.items():
    c = Counter(v)
    rights = sum(x in want[k] for x in v)
    if len(c) > 1 or rights < len(v):
        print(f'{k}: {rights}/{len(v)} right  {dict(c)}  want {want[k]}')
