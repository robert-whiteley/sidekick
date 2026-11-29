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
print('system chars', len(system), 'tokens', len(eng.tokenize(system)), flush=True)

base = eng.create_conversation(system_message=system or None, max_output_tokens=mt, sampler_config=greedy)
lib = base._lib
try:
    fn = lib.litert_lm_conversation_render_preface_to_string
    fn.restype = ctypes.c_int
    fn.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_char_p)]
    out = ctypes.c_char_p()
    rc = fn(base._ptr, ctypes.byref(out))
    preface = out.value.decode('utf-8') if out.value else ''
    print('preface rc', rc, 'chars', len(preface), 'head', repr(preface[:120]), 'tail', repr(preface[-160:]), flush=True)
except Exception as e:  # pylint: disable=broad-exception-caught
    preface = None
    print('render_preface failed', e, flush=True)
msg = base.render_message_to_string(it0['prompt'])
print('message rendered', repr(msg[:200]), '...', repr(msg[-120:]), flush=True)

def text_of(m):
    return ''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m)

# 1. The Conversation path, as ask.py does today.
conv_out, conv_t = [], []
for it in items:
    t0 = time.time()
    c = base.clone()
    m = c.send_message(it['prompt'])
    try:
        b = c.get_benchmark_info()
        pre = (b.last_prefill_token_count, round(b.last_prefill_tokens_per_second), b.last_decode_token_count)
    except Exception as e:  # pylint: disable=broad-exception-caught
        pre = str(e)
    tc = c.token_count if hasattr(c, 'token_count') else None
    c.close()
    conv_t.append(time.time() - t0)
    conv_out.append(text_of(m))
    print('conv', it['id'], round(conv_t[-1], 2), 's prefill/tps/decode', pre, 'tokens', tc, repr(conv_out[-1][:80]), flush=True)
print('conversation median', round(statistics.median(conv_t), 2), flush=True)

# 2. A Session with the preface read once, cloned per prompt.
if preface:
    for variant in ('as rendered', 'template applied'):
        try:
            if variant == 'as rendered':
                s0 = eng.create_session(apply_prompt_template=False, sampler_config=greedy, max_output_tokens=mt)
                t0 = time.time()
                s0.run_prefill([preface])
            else:
                continue
            print(variant, 'preface prefill', round(time.time() - t0, 2), 's', flush=True)
            same, ts = 0, []
            for it, want in zip(items, conv_out):
                t0 = time.time()
                s = s0.clone()
                s.run_prefill([base.render_message_to_string(it['prompt'])])
                r = s.run_decode()
                s.close()
                ts.append(time.time() - t0)
                got = r.texts[0] if r.texts else ''
                same += got.strip() == want.strip()
                print('sess', it['id'], round(ts[-1], 2), 's', 'same' if got.strip() == want.strip() else 'DIFFERENT', repr(got[:80]), flush=True)
            print(variant, 'median', round(statistics.median(ts), 2), 'same', same, 'of', len(items), flush=True)
        except Exception as e:  # pylint: disable=broad-exception-caught
            print(variant, 'failed', e, flush=True)
sys.stdout.flush()
os._exit(0)
