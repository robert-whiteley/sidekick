"""Probe (temporary): can the base be prefilled once through a Session, with the same replies?"""
import ctypes, json, os, statistics, sys, time

import litert_lm

model, d = sys.argv[1], sys.argv[2]
n = int(sys.argv[3]) if len(sys.argv) > 3 else 12
items = [it for it in json.load(open(f'{d}/pending.json'))['items'] if not it.get('history')][:n]
litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
eng = litert_lm.Engine(model, backend=litert_lm.interfaces.CPU(thread_count=os.cpu_count() or 4),
                       max_num_tokens=4096, enable_benchmark=True)
greedy = litert_lm.SamplerConfig(top_k=1, top_p=1.0, temperature=1.0)
it0 = items[0]
system, mt = it0['system'], it0['max_tokens'] or 256
items = [it for it in items if it['system'] == system and (it['max_tokens'] or 256) == mt]
print('items', len(items), 'system tokens', len(eng.tokenize(system)), 'max_tokens', mt, flush=True)


def text_of(m):
    return ''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m)


def new_base():
    return eng.create_conversation(system_message=system or None, max_output_tokens=mt, sampler_config=greedy)


def bench_of(x):
    try:
        b = x.get_benchmark_info()
        return (b.last_prefill_token_count, round(b.last_prefill_tokens_per_second), b.last_decode_token_count)
    except Exception as e:  # pylint: disable=broad-exception-caught
        return str(e)[:60]


def conv_clone(base):
    out, ts = [], []
    for it in items:
        t0 = time.time()
        c = base.clone()
        m = c.send_message(it['prompt'])
        info = bench_of(c)
        c.close()
        ts.append(time.time() - t0)
        out.append(text_of(m).strip())
        if len(out) <= 6:
            print('  clone', it['id'], round(ts[-1], 2), info, repr(out[-1][:40]), flush=True)
    return out, ts


def conv_fresh(k):
    out, ts = [], []
    for it in items[:k]:
        t0 = time.time()
        c = new_base()
        m = c.send_message(it['prompt'])
        c.close()
        ts.append(time.time() - t0)
        out.append(text_of(m).strip())
    return out, ts


base = new_base()
lib = base._lib
fn = lib.litert_lm_conversation_render_preface_to_string
fn.restype = ctypes.c_int
fn.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_char_p)]
o = ctypes.c_char_p()
rc = fn(base._ptr, ctypes.byref(o))
preface = o.value.decode('utf-8') if o.value else ''
full0 = base.render_message_to_string(it0['prompt'])
print('preface rc', rc, 'chars', len(preface), 'full starts with it', full0.startswith(preface),
      'delta', repr(full0[len(preface):]), flush=True)


def sess_clone(s0):
    out, ts = [], []
    for it in items:
        t0 = time.time()
        full = base.render_message_to_string(it['prompt'])
        assert full.startswith(preface)
        s = s0.clone()
        s.run_prefill([full[len(preface):]])
        r = s.run_decode()
        info = bench_of(s)
        s.close()
        ts.append(time.time() - t0)
        out.append((r.texts[0] if r.texts else '').strip())
        if len(out) <= 6:
            print('  sess', it['id'], round(ts[-1], 2), info, repr(out[-1][:40]), flush=True)
    return out, ts


def agree(a, b):
    k = min(len(a), len(b))
    return f'{sum(x == y for x, y in zip(a, b))}/{k}'


c1, t1 = conv_clone(base)
c2, t2 = conv_clone(base)
print('clone of an unread base: median', round(statistics.median(t1 + t2), 2), 'mean', round(statistics.mean(t1 + t2), 2),
      'two passes agree', agree(c1, c2), flush=True)
f1, tf = conv_fresh(12)
print('fresh conversation each: median', round(statistics.median(tf), 2), 'agrees with clone pass 1', agree(f1, c1),
      'pass 2', agree(f1, c2), flush=True)
s0 = eng.create_session(apply_prompt_template=False, sampler_config=greedy, max_output_tokens=mt)
t0 = time.time()
s0.run_prefill([preface])
print('session: preface read once in', round(time.time() - t0, 2), 's', bench_of(s0), flush=True)
s1, ts1 = sess_clone(s0)
s2, ts2 = sess_clone(s0)
print('session clone: median', round(statistics.median(ts1 + ts2), 2), 'mean', round(statistics.mean(ts1 + ts2), 2),
      'two passes agree', agree(s1, s2), flush=True)
print('session vs fresh conversation', agree(s1, f1), 'session vs clone pass 1', agree(s1, c1), 'pass 2', agree(s1, c2), flush=True)
for it, a, b, c in zip(items, c1, s1, f1 + [None] * len(items)):
    if a != b or (c is not None and c != b):
        print('  differs', it['id'], 'clone', repr(a[:30]), 'session', repr(b[:30]), 'fresh', repr(c[:30]) if c is not None else '-', flush=True)
sys.stdout.flush()
os._exit(0)
