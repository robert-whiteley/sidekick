"""Asks the app's chat model the prompts a bench left pending, on the CPU through LiteRT-LM's
Python package (the app's runtime, same version), and adds the replies to replies.json.

    python ask.py MODEL.litertlm BENCH_DIR [--runs N] [--greedy]

BENCH_DIR/pending.json holds {"items": [{id, prompt, system, max_tokens}]}, written by the jest
side (replay.ts) with exactly what the app passed. Like the app's cacheSystem, each system prompt
is read once and kept; every prompt is asked on a copy of it. An item with "history" (the chat's
earlier turns, [[user, model], ...]) continues that chat: the turns are read in after the system
prompt as the chat's own messages (create_conversation(messages=...), the initial messages the
app's LlmEngine.kt and Llm.swift start a chat with), and the prompt is asked after them. That is
both a kept chat (the turns the model's chat holds) and one that starts again after the model
was reloaded, a compaction or Try again (the turns the app hands back: GenerateOptions.turns). --runs N asks each prompt N times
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


def continued(it):
    """A chat that already holds the item's earlier turns."""
    msgs = [{'role': 'system', 'content': it['system']}] if it['system'] else []
    for user, said in it['history']:
        msgs += [{'role': 'user', 'content': user}, {'role': 'assistant', 'content': said}]
    return eng.create_conversation(messages=msgs, max_output_tokens=it['max_tokens'] or 256,
                                   sampler_config=sampler)


for it in items:
    key = (it['system'], it['max_tokens'])
    if not it.get('history') and key not in bases:
        bases[key] = eng.create_conversation(system_message=it['system'] or None,
                                             max_output_tokens=it['max_tokens'] or 256,
                                             sampler_config=sampler)
    out = []
    for _ in range(runs):
        t0 = time.time()
        c = continued(it) if it.get('history') else bases[key].clone()
        m = c.send_message(it['prompt'])
        c.close()
        times.append(time.time() - t0)
        out.append(''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m))
    replies[it['id']] = out if runs > 1 else out[0]
    json.dump(replies, open(path, 'w'), ensure_ascii=False)
print(f'asked {len(items)} x {runs}, median {statistics.median(times) if times else 0:.2f} s', flush=True)
# The kept chats are closed before the engine goes: left open, the engine's own clean-up crashed
# at exit (a segmentation fault after the replies were written), which failed the bench.
for b in bases.values():
    b.close()
sys.stdout.flush()
os._exit(0)
