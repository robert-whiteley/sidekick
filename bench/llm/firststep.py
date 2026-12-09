"""Step choice alone: the first step of each compound request (bench/llm/agent-cases.ts), on one
model, scored on the tool it picks (docs/BENCH.md, "Models for task steps").

    python firststep.py MODEL.litertlm PENDING.json WANTS.json OUT.json [--fit]

PENDING.json is the agent bench's pending.json (jest, no model); WANTS.json the cases' wanted
plans ({id, plan, held}). A reply is right when its first step names the wanted first tool (or
is "1" for a request that is one step and wants no plan). --fit drops the worked examples from
the prompt (keeps the last request) for a model whose context is too short for all of it.
Prints and writes the score, seconds a pick, and the failures. Standard library + litert-lm-api.
"""
import json, os, re, statistics, sys, time

import litert_lm

model, pending, wants, out = sys.argv[1:5]
fit = '--fit' in sys.argv
# --functions: the tools as function declarations (the way a FunctionGemma build is trained) and
# the last request alone; the pick is the function it calls.
functions = '--functions' in sys.argv
litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
eng = litert_lm.Engine(model, backend=litert_lm.interfaces.CPU(thread_count=os.cpu_count() or 4),
                       max_num_tokens=4096)
want = {w['id']: w for w in json.load(open(wants))}


class Declared(litert_lm.interfaces.Tool):
    def __init__(self, name, text):
        self.name, self.text = name, text

    def get_tool_description(self):
        return {'type': 'function', 'function': {
            'name': self.name, 'description': self.text,
            'parameters': {'type': 'object', 'properties': {'do': {'type': 'string', 'description': 'what to do, as a short request'}},
                           'required': ['do']}}}

    def execute(self, param):
        return 'ok'


def declared(system):
    lines = system.split('Tools:\n', 1)[-1].split('\n\n')[0].splitlines()
    return [Declared(a.strip(), b.strip()) for a, _, b in (l.partition(':') for l in lines) if b and re.fullmatch(r'\w+', a.strip())]


plan_of = {k: v['plan'] for k, v in want.items()}
rows = []
for it in json.load(open(pending))['items']:
    m = re.match(r'agent:(.+):first#0$', it['id'])
    if not m:
        continue
    prompt = it['prompt']
    if fit:
        blocks = prompt.split('\n\n')
        prompt = blocks[-1] if len(blocks) > 1 else prompt
    if functions:
        prompt = prompt.split('\n\n')[-1].replace('Step 1:', '').strip()
        every = declared(it['system'])
        # The most the 1024-token context holds: the wanted first tool among 11 others, each
        # description cut to 40 characters (so this is the model's best case, not the app's).
        keep = set(plan_of[m.group(1)][0]['tool'].split('|')) if plan_of[m.group(1)] else set()
        pick = [t for t in every if t.name in keep] + [t for t in every if t.name not in keep][:11]
        for t in pick:
            t.text = t.text[:40]
        c = eng.create_conversation(system_message='You are a model that can do function calling with the following functions',
                                    tools=pick, automatic_tool_calling=False, max_output_tokens=90)
    else:
        c = eng.create_conversation(system_message=it['system'] or None, max_output_tokens=90)
    t0 = time.time()
    try:
        r = c.send_message(prompt)
        reply = ''.join(p.get('text', '') for p in r.get('content', [])) if isinstance(r, dict) else str(r)
        calls = (r.get('tool_calls') or []) if isinstance(r, dict) else []
        if calls:
            f = calls[0].get('function', calls[0])
            reply = '{"tool":"%s","do":%s}' % (f.get('name'), json.dumps(f.get('arguments')))
    except RuntimeError as e:
        reply = f'[error: {str(e)[-90:]}]'
    finally:
        c.close()
    secs = time.time() - t0
    w = want[m.group(1)]
    first = re.search(r'"tool"\s*:\s*"(\w+)"', reply)
    plan = w['plan']
    if plan is None:
        ok = reply.strip().startswith('1') or first is None and 'DONE' not in reply and 'error' not in reply
        ok = reply.strip().startswith('1')
    else:
        ok = bool(first) and first.group(1) in plan[0]['tool'].split('|')
    rows.append({'id': m.group(1), 'held': w['held'], 'ok': ok, 'secs': secs, 'reply': reply.strip()[:120]})
    print(('ok  ' if ok else 'MISS'), m.group(1), reply.strip()[:80].replace('\n', ' '), flush=True)
n = len(rows)
good = sum(r['ok'] for r in rows)
held = [r for r in rows if r['held']]
res = {'right': good, 'of': n, 'held_right': sum(r['ok'] for r in held), 'held_of': len(held),
       'median_secs': round(statistics.median(r['secs'] for r in rows), 2), 'rows': rows}
json.dump(res, open(out, 'w'), indent=1)
print(f'first step: {good}/{n} right (held out {res["held_right"]}/{res["held_of"]}), median {res["median_secs"]} s')
sys.stdout.flush()
os._exit(0)
