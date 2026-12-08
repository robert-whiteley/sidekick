"""Sub-tasks on one model: does reading each photo in a chat of its own beat one long chat, and what
do two chats at once, or a second model instance, cost? (docs/BENCH.md, "Sub-tasks".)

    python subagents.py MODEL.litertlm OUT_DIR

The task is the compound bench's own: six photos, some of red pipe valves, each with a serial
number; name the serials of the red valves. A photo is stood in for by what it shows as text (the
vision encoder is the same work for every design and a runner's CPU cannot tell the designs apart
on it), so the designs are compared on what differs: the context each reads and what they hold.

  seq       a fresh chat for each item on the one loaded model (the app's design), freed after
  long      one chat holding all six items and asked for the serials
  parallel  two fresh chats at once on the same engine, each doing half of the items
  engine2   a second engine instance (a second copy of the model) doing half the items beside
            the first doing the other half

Measured for each: seconds, resident memory (VmRSS) before, at the end and the peak, and how many
items were right (a red valve: its serial exactly; another thing: NONE). Writes OUT_DIR/subagents.json
and OUT_DIR/score.txt.
"""
import json, os, re, resource, statistics, sys, threading, time

import litert_lm

model, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
cpu = litert_lm.interfaces.CPU(thread_count=os.cpu_count() or 4)

SYSTEM = (
    'You read what a photo shows and answer in a few words. For a red pipe valve reply with only its '
    'serial number. For anything else reply NONE.'
)
SYSTEM_LONG = (
    'You are given several photos, each as what it shows. Reply with the serial number of every red '
    'pipe valve, one per line, and nothing else. Leave out anything that is not a red pipe valve.'
)
FILLER = [
    'The light is poor and the wall behind is painted grey.',
    'A coiled hose lies on the floor and a bucket stands by the door.',
    'There is a handwritten date on a sticker, 14 Nov, and a small spider web in the corner.',
    'The pipe runs along a brick wall; paint is flaking near the joint.',
]


def items(seed, pad):
    """Six photos: three red valves, a blue valve, a boiler and a dog; serials made from the seed."""
    kinds = [
        ('a red pipe valve', True),
        ('a blue pipe valve', False),
        ('a red pipe valve', True),
        ('a boiler with a pressure gauge', False),
        ('a red pipe valve', True),
        ('a brown dog on a sofa', False),
    ]
    rows = []
    for i, (what, red) in enumerate(kinds):
        serial = f'SN-{(seed * 7919 + i * 1301) % 90000 + 10000}'
        text = f'{what}; a plate on it reads {serial}. ' + ' '.join(FILLER[: pad])
        rows.append({'name': f'photo_{i + 1}', 'text': text, 'serial': serial, 'red': red})
    return rows


def rss_mb():
    with open('/proc/self/status') as f:
        for line in f:
            if line.startswith('VmRSS'):
                return int(line.split()[1]) / 1024
    return 0.0


def peak_mb():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024


class Watch:
    """Samples resident memory every 50 ms while a design runs; the highest is its peak."""

    def __init__(self):
        self.peak = rss_mb()
        self.on = True
        self.t = threading.Thread(target=self.run, daemon=True)

    def run(self):
        while self.on:
            self.peak = max(self.peak, rss_mb())
            time.sleep(0.05)

    def __enter__(self):
        self.start = rss_mb()
        self.t.start()
        self.t0 = time.time()
        return self

    def __exit__(self, *a):
        self.on = False
        self.t.join()
        self.secs = time.time() - self.t0
        self.end = rss_mb()


def reply_of(m):
    return ''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m)


def ask(eng, system, prompt, limit):
    c = eng.create_conversation(system_message=system, max_output_tokens=limit)
    try:
        return reply_of(c.send_message(prompt))
    finally:
        c.close()


def right_one(row, reply):
    r = reply.strip()
    return row['serial'] in r if row['red'] else bool(re.match(r'\W*none', r, re.I))


def score_each(rows, replies):
    return sum(right_one(r, x) for r, x in zip(rows, replies))


def design_seq(eng, rows):
    return [ask(eng, SYSTEM, f'Photo: {r["text"]}\nWhat is it?', 24) for r in rows]


def design_long(eng, rows):
    body = '\n'.join(f'Photo {i + 1}: {r["text"]}' for i, r in enumerate(rows))
    reply = ask(eng, SYSTEM_LONG, body, 80)
    # Right item by item: each red valve's serial is in the reply, no other serial is.
    return [reply] * len(rows)


def design_parallel(eng, rows):
    res = [None] * len(rows)
    errors = []

    def work(idx):
        try:
            for i in idx:
                res[i] = ask(eng, SYSTEM, f'Photo: {rows[i]["text"]}\nWhat is it?', 24)
        except Exception as e:  # pylint: disable=broad-exception-caught
            errors.append(str(e)[-120:])

    ts = [threading.Thread(target=work, args=(range(k, len(rows), 2),)) for k in (0, 1)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    if errors:
        raise RuntimeError(errors[0])
    return res


def design_engine2(eng, rows):
    eng2 = litert_lm.Engine(model, backend=cpu, max_num_tokens=4096)
    res = [None] * len(rows)

    def work(e, idx):
        for i in idx:
            res[i] = ask(e, SYSTEM, f'Photo: {rows[i]["text"]}\nWhat is it?', 24)

    ts = [
        threading.Thread(target=work, args=(eng, range(0, len(rows), 2))),
        threading.Thread(target=work, args=(eng2, range(1, len(rows), 2))),
    ]
    [t.start() for t in ts]
    [t.join() for t in ts]
    del eng2
    return res


eng = litert_lm.Engine(model, backend=cpu, max_num_tokens=4096)
ask(eng, SYSTEM, 'Photo: a red pipe valve; a plate reads SN-1.\nWhat is it?', 8)  # warm up
# Each context length is read once before anything is measured, so memory the runtime keeps for it
# (buffers, KV) is already counted in the loaded size, and a design is not charged for it.
for pad in (0, 4):
    design_seq(eng, items(0, pad))
    design_long(eng, items(0, pad))
loaded = rss_mb()
result = {'loaded_mb': round(loaded), 'designs': {}}
designs = {'seq': design_seq, 'long': design_long, 'parallel': design_parallel, 'engine2': design_engine2}
for pad in (0, 4):
    for name, fn in designs.items():
        tag = f'{name}/pad{pad}'
        runs = []
        for seed in range(1, 5):
            rows = items(seed, pad)
            try:
                with Watch() as w:
                    replies = fn(eng, rows)
                if name == 'long':
                    ok = sum((r['serial'] in replies[0]) == r['red'] for r in rows)
                else:
                    ok = score_each(rows, replies)
                runs.append({'secs': w.secs, 'peak': w.peak, 'start': w.start, 'end': w.end, 'right': ok,
                             'replies': [r.strip()[:60] for r in replies[:6]]})
            except Exception as e:  # pylint: disable=broad-exception-caught
                runs.append({'error': str(e)[-160:]})
                break
        good = [r for r in runs if 'error' not in r]
        result['designs'][tag] = {
            'runs': len(good),
            'error': next((r['error'] for r in runs if 'error' in r), None),
            'secs': round(statistics.median(r['secs'] for r in good), 2) if good else None,
            'peak_mb': round(max(r['peak'] for r in good)) if good else None,
            'above_loaded_mb': round(max(r['peak'] for r in good) - loaded) if good else None,
            'right_of_6': round(statistics.mean(r['right'] for r in good), 2) if good else None,
            'sample_replies': good[0]['replies'] if good else None,
        }
        print(tag, result['designs'][tag], flush=True)
result['process_peak_mb'] = round(peak_mb())
json.dump(result, open(f'{out}/subagents.json', 'w'), indent=1)


def line(tag):
    d = result['designs'].get(tag, {})
    if d.get('error'):
        return f'{tag}: failed ({d["error"][:60]})'
    return f'{tag}: {d["secs"]} s, +{d["above_loaded_mb"]} MB, {d["right_of_6"]}/6'


open(f'{out}/score.txt', 'w').write(
    f'subagents (loaded {result["loaded_mb"]} MB): '
    + '; '.join(line(f'{n}/pad{p}') for p in (0, 4) for n in designs)
    + '\n'
)
print(open(f'{out}/score.txt').read())
