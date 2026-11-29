"""Asks the app's chat model the prompts a bench left pending, on the CPU through LiteRT-LM's
Python package (the app's runtime, same version), and adds the replies to replies.json.

    python ask.py MODEL.litertlm BENCH_DIR [--runs N] [--greedy]

BENCH_DIR/pending.json holds {"items": [{id, prompt, system, max_tokens}]}, written by the jest
side (replay.ts) with exactly what the app passed. Like the app's cacheSystem, each system prompt
is read once and kept; every prompt is asked on a copy of it. --runs N asks each prompt N times
(replies become lists); --greedy uses top_k=1 instead of the model's own sampler (the app's).
Prints how many were asked and the median seconds per prompt.
"""
import json, os, statistics, sys, time

import litert_lm

model, d = sys.argv[1], sys.argv[2]
runs = int(sys.argv[sys.argv.index('--runs') + 1]) if '--runs' in sys.argv else 1
greedy = '--greedy' in sys.argv
items = json.load(open(f'{d}/pending.json'))['items']
path = f'{d}/replies.json'
replies = json.load(open(path)) if os.path.exists(path) else {}

litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
eng = litert_lm.Engine(model, backend=litert_lm.interfaces.CPU(thread_count=os.cpu_count() or 4),
                       max_num_tokens=4096)
sampler = litert_lm.SamplerConfig(top_k=1, top_p=1.0, temperature=1.0) if greedy else None
bases = {}
times = []
for it in items:
    key = (it['system'], it['max_tokens'])
    if key not in bases:
        bases[key] = eng.create_conversation(system_message=it['system'] or None,
                                             max_output_tokens=it['max_tokens'] or 256,
                                             sampler_config=sampler)
    out = []
    for _ in range(runs):
        t0 = time.time()
        c = bases[key].clone()
        m = c.send_message(it['prompt'])
        c.close()
        times.append(time.time() - t0)
        out.append(''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m))
    replies[it['id']] = out if runs > 1 else out[0]
    json.dump(replies, open(path, 'w'), ensure_ascii=False)
print(f'asked {len(items)} x {runs}, median {statistics.median(times) if times else 0:.2f} s', flush=True)
