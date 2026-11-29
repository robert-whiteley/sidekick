"""Sorter flows on the laptop (LiteRT-LM CPU, the app's Gemma file), each system prompt
prefilled once and cloned per request (the app's cacheSystem).
Usage: eval2.py model dump.json flow.py [out.json]
flow.py defines SYSTEMS {name: text-or-callable(dump)} and route(ask, item, dump) -> label,
where ask(name, prompt, max_tokens=5) returns the model's text.
Prints tune / held-out / extra scores, per-request time, and the misses."""
import json, sys, re, time, random, statistics, importlib.util, os
import litert_lm

model, dump_path, flow_path = sys.argv[1], sys.argv[2], sys.argv[3]
out_path = sys.argv[4] if len(sys.argv) > 4 else None
d = json.load(open(dump_path))
spec = importlib.util.spec_from_file_location('flow', flow_path)
flow = importlib.util.module_from_spec(spec)
spec.loader.exec_module(flow)

ids = sorted(it['id'] for it in d['items'])
HELD = set(random.Random(68).sample(ids, 40))
# Own-life questions the web check saw go to lookup (not bench items): want answer.
EXTRA = [
    ('own-passport', 'Is my passport still valid?'),
    ('own-groceries', 'What did I spend on groceries last week?'),
    ('own-bills', 'Have I paid the electricity bill?'),
    ('own-car', 'When does my car registration run out?'),
    ('own-train', 'What time is my train tomorrow?'),
]
items = list(d['items'])
if os.environ.get('ONLY'):
    keep = os.environ['ONLY'].split(',')
    items = [x for x in items if x['id'] in keep]
items += [{'id': i, 'q': q, 'want': ['answer'], 'prompt': f'Request: {q}', 'extra': True} for i, q in EXTRA]
# Cloud emulator reports (28 Nov), checked apart from the score.
BUGS = [
    ('bug-interp', 'Stop the interpreter', ['do:interpreter']),
    ('bug-interp2', 'Stop interpreting', ['do:interpreter']),
    ('bug-delete', 'Delete everything from the last hour', ['do:app_setting']),
    ('bug-lookup-on', 'Turn on online lookup', ['do:app_setting']),
    ('bug-yesterday', 'What did I do yesterday?', ['answer', 'do:recap']),
    ('bug-plumber', 'What did Tom say about the plumber?', ['answer', 'do:recap']),
    ('bug-skip', 'Skip this song', ['do:media']),
    ('bug-cancel-timer', 'Cancel the timer', ['do:timer']),
    ('bug-keep', 'What is the keep period for recordings?', ['do:app_setting']),
]
items += [{'id': i, 'q': q, 'want': w, 'prompt': f'Request: {q}', 'extra': True} for i, q, w in BUGS]
LOOK = ('Who won the 1998 World Cup?', "I'm not sure. I can look that up online if you like.")
TR = ('Translate good morning to Spanish', 'Buenos días')
FOLLOW = [
    ('fu-yes', 'yes', LOOK, ['lookup']),
    ('fu-yes-please', 'Yes please', LOOK, ['lookup']),
    ('fu-zh-yes', '是的', LOOK, ['lookup']),
    ('fu-ja-yes', 'はい、お願いします', LOOK, ['lookup']),
    ('fu-french', 'and in French?', TR, ['do:translate', 'answer']),
    ('fu-zh-french', '法语呢？', TR, ['do:translate', 'answer']),
    ('fu-730', 'make it 7:30', ('Set an alarm for 7', 'Alarm set for 7:00.'), ['do:alarm']),
    ('fu-sunday', 'and on Sunday?', ("What's the weather tomorrow?", 'Sunny, 18 degrees.'), ['do:weather']),
    ('fu-at6', 'at 6', ('Remind me to call Mum', 'When should I remind you?'), ['do:reminder']),
    ('fu-sarah', 'send that to Sarah as well', ('Text Tom I am late', 'Sent to Tom: I am late.'), ['do:message']),
    ('fu-no', 'no thanks', ('Who won the 1998 World Cup?', "I'm not sure. I can look that up online if you like."), ['answer']),
    ('fu-second', 'tell me more about the second one', ('Name two cafés in Bath', 'Colonna and Small, and Society Café.'), ['answer']),
]
items += [{'id': i, 'q': q, 'want': w, 'prompt': f'Request: {q}', 'prev': p, 'extra': True, 'fu': True} for i, q, p, w in FOLLOW]

litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
eng = litert_lm.Engine(model, backend=litert_lm.interfaces.CPU(thread_count=8), max_num_tokens=4096)
bases = {}


def ask(name, prompt, max_tokens=5):
    key = (name, max_tokens)
    if key not in bases:
        s = flow.SYSTEMS[name]
        s = s(d) if callable(s) else s
        bases[key] = eng.create_conversation(system_message=s, max_output_tokens=max_tokens)
        bases[key].clone().send_message('Request: hello')  # prefill the base once
    c = bases[key].clone()
    m = c.send_message(prompt)
    c.close()
    return ''.join(p.get('text', '') for p in m['content'])


for k, s in flow.SYSTEMS.items():
    s = s(d) if callable(s) else s
    print(f'system {k}: {len(s)} chars', flush=True)
ask(next(iter(flow.SYSTEMS)), 'Request: warm up')
res = {}
times = []
for it in items:
    t0 = time.time()
    got = flow.route(ask, it, d)
    dt = time.time() - t0
    times.append(dt)
    res[it['id']] = got
tune = [it for it in items if it['id'] not in HELD and not it.get('extra')]
held = [it for it in items if it['id'] in HELD]
extra = [it for it in items if it.get('extra') and not it.get('fu')]
fus = [it for it in items if it.get('fu')]
sc = lambda xs: sum(res[x['id']] in x['want'] for x in xs)
print(f"ALL {sc(tune)+sc(held)}/{len(tune)+len(held)}  tune {sc(tune)}/{len(tune)}  held {sc(held)}/{len(held)}  "
      f"own-life+bugs {sc(extra)}/{len(extra)}  follow-ups {sc(fus)}/{len(fus)}  median {statistics.median(times):.2f} s  mean {statistics.mean(times):.2f} s", flush=True)
for it in items:
    if res[it['id']] not in it['want']:
        print(f"  miss{' [held]' if it['id'] in HELD else ''} {it['id']}: {it['q']!r} -> {res[it['id']]} want {it['want'][:3]}")
if out_path:
    json.dump(res, open(out_path, 'w'))
