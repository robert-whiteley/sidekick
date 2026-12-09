"""Speed, memory, load time and chat contention of the models a background task step could use
(docs/BENCH.md, "Models for task steps").

    python submodel.py single MODEL.litertlm PENDING.json OUT.json
    python submodel.py pair   MAIN.litertlm SMALL.litertlm PENDING.json OUT.json

PENDING.json is an agent bench's pending.json (the real step-choice prompts: ids ending
":first#0"). single: load time, memory the model holds, tokens a second read and written on a
step-choice prompt. pair: the main model loaded, then the small one beside it (memory of each),
then the main model's chat on its own (before and after the small one is loaded), and again while the small model reads step after step
in a thread of its own (the chat's time to first word and words a second, with and without it).
Standard library and litert-lm-api only.
"""
import json, os, statistics, sys, threading, time

import litert_lm

litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
CORES = os.cpu_count() or 4


def rss_mb():
    with open('/proc/self/status') as f:
        for line in f:
            if line.startswith('VmRSS'):
                return int(line.split()[1]) / 1024
    return 0.0


def load(path, threads):
    t0 = time.time()
    e = litert_lm.Engine(path, backend=litert_lm.interfaces.CPU(thread_count=threads), max_num_tokens=4096,
                         enable_benchmark=True)
    return e, time.time() - t0


def ask(eng, it, limit=60):
    """One reply in a chat of its own: (text, first-word s, read tok/s, write tok/s, read, written)."""
    c = eng.create_conversation(system_message=it['system'] or None, max_output_tokens=limit)
    try:
        m = c.send_message(it['prompt'])
        b = c.get_benchmark_info()
        text = ''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m)
        return (text, b.time_to_first_token_in_second, b.last_prefill_tokens_per_second,
                b.last_decode_tokens_per_second, b.last_prefill_token_count, b.last_decode_token_count)
    finally:
        c.close()


def steps(pending):
    items = [i for i in json.load(open(pending))['items'] if i['id'].endswith(':first#0')]
    # TRIM=N: the system prompt cut to N characters, for a model whose context is too short for the
    # whole step prompt (the FunctionGemma builds hold 1024 tokens): speed only, not a fair reply.
    n = int(os.environ.get('TRIM') or 0)
    if n:
        items = [dict(i, system=i['system'][:n]) for i in items]
    return items[:12]


def summary(rows):
    return {'first_word_s': round(statistics.median(r[1] for r in rows), 2),
            'read_tps': round(statistics.median(r[2] for r in rows), 1),
            'write_tps': round(statistics.median(r[3] for r in rows), 1),
            'read_tokens': round(statistics.median(r[4] for r in rows)),
            'written_tokens': round(statistics.median(r[5] for r in rows))}


mode, out = sys.argv[1], sys.argv[-1]
res = {'cores': CORES}
base = rss_mb()
if mode == 'single':
    path, pending = sys.argv[2:4]
    eng, secs = load(path, CORES)
    ask(eng, steps(pending)[0], 8)
    res.update(load_s=round(secs, 1), model_mb=round(rss_mb() - base))
    res.update(summary([ask(eng, it) for it in steps(pending)]))
else:
    main_path, small_path, pending = sys.argv[2:5]
    its = steps(pending)
    main, secs = load(main_path, CORES)
    ask(main, its[0], 8)
    res['chat_solo'] = summary([ask(main, it, 40) for it in its[:6]])
    after_main = rss_mb()
    res.update(main_load_s=round(secs, 1), main_mb=round(after_main - base))
    # The small model gets two of the cores, the way the app would hold it back.
    small, secs = load(small_path, max(1, CORES // 2))
    ask(small, its[0], 8)
    res.update(small_load_s=round(secs, 1), small_mb=round(rss_mb() - after_main), both_mb=round(rss_mb() - base))
    res['chat_alone_with_small_loaded'] = summary([ask(main, it, 40) for it in its[:6]])
    stop = threading.Event()
    done = []

    def work():
        n = 0
        while not stop.is_set():
            t0 = time.time()
            ask(small, its[n % len(its)], 40)
            done.append(time.time() - t0)
            n += 1

    t = threading.Thread(target=work)
    t.start()
    time.sleep(1)
    res['chat_beside_small'] = summary([ask(main, it, 40) for it in its[:6]])
    stop.set()
    t.join()
    res['small_steps_during'] = len(done)
    res['small_step_s'] = round(statistics.median(done), 2) if done else None
    res['peak_rss_mb'] = round(rss_mb() - base)
json.dump(res, open(out, 'w'), indent=1)
print(json.dumps(res, indent=1))
sys.stdout.flush()
os._exit(0)
