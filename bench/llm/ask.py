"""Asks the app's chat model the prompts a bench left pending, on the CPU through LiteRT-LM's
Python package (the app's runtime, same version), and adds the replies to replies.json.

    python ask.py MODEL.litertlm BENCH_DIR [--runs N] [--greedy] [--no-prefill] [--only RE | --skip RE]

BENCH_DIR/pending.json holds {"items": [{id, prompt, system, max_tokens}]}, written by the jest
side (replay.ts) with exactly what the app passed. Like the app's cacheSystem, each system prompt
is read once and kept; every prompt is asked on a copy of it. The prompts of one system prompt are
asked together and only that one is kept at a time: a bench with many system prompts (multi.ts)
otherwise held them all in memory and the runner slowed to a crawl. An item with "history" (the chat's
earlier turns, [[user, model], ...]) continues that chat: the turns are read in after the system
prompt as the chat's own messages (create_conversation(messages=...), the initial messages the
app's LlmEngine.kt and Llm.swift start a chat with), and the prompt is asked after them. That is
both a kept chat (the turns the model's chat holds) and one that starts again after the model
was reloaded, a compaction or Try again (the turns the app hands back: GenerateOptions.turns). --runs N asks each prompt N times
(replies become lists); --greedy uses top_k=1 instead of the model's own sampler (the app's).
Prints progress every 100 prompts, then how many were asked and the median seconds per prompt.

An item with "image" (a file under BENCH_DIR, or a list of them; the vision bench) is asked with
its photos: each is shrunk to the item's "edge" px (the app's ModelImage.kt; "#x,y,w,h" after a
name first cuts that part from the file's own pixels, the app's imageRegion) and read at the
item's "visual_tokens" image tokens (LlmEngine.kt's visual token budget). A history turn may
carry the photo it was asked with as a third entry. An item with "kept" holds a chat that goes on
(the blind round): its earlier turns are read before the clock starts, as the phone's kept chat
already holds them, and its time is the new message's alone. Needs Pillow; the engine then loads its
vision encoder too. BENCH_DIR/times.json gets, per prompt, the seconds it took (every bench) and, with photos, the
tokens read and written.

Reading the system prompt once: the package's Conversation has no way to read its system prompt
before the first message (the app's Kotlin API has: prefillPrefaceOnInit), so a copy of an unread
conversation reads the whole system prompt again with every prompt (about 1,900 tokens for the
sorter: 5 seconds of every other prompt on a runner). So the text is taken from the Conversation
(the chat template's own rendering of the system prompt, the turns and the message) and given to
a Session that has read the system prompt's part once: the model reads the same tokens in the
same order, and only the new ones each time (1,920 + 17 tokens instead of 1,937 at once).
Measured with --greedy against the Conversation alone (--no-prefill), one part of each bench:
the same reply to the character for the sorter (73 of 73, 0.46 s a prompt instead of 1.5 to
3.5), the browser-link check (50 of 50, 0.45 s instead of 3.5), the argument step (67 of 67)
and the sheet questions (11 of 11); the last two are no faster, their time goes into writing
the reply. The chat-context bench's long free answers were the same in 72 of 94 and worded
differently in the rest (the same tokens read in two steps is not the same arithmetic to the
last bit, and one changed word changes the rest of a story), so run.sh asks that bench with
--no-prefill.

Constrained decoding: an item with "constraint" (replay.ts, from the app's constrain-logic.ts:
a one-letter check's letters) is the phone's constrained pass.
The package's Session has no response format, so such an item is asked through a Conversation
made with LLGuidance (the provider alone, as the phone's ConversationConfig.enableResponseFormat:
not the tool-call constraints), which reads its system prompt again each time. To keep the times
like the phone's, it is asked three ways: constrained (its reply), unconstrained the same way,
and the usual fast way; its time is the fast one plus what the constraint added (constrained
minus unconstrained, measured side by side, the response format's provider made for each
conversation as stock LiteRT-LM does). The app's Android library builds LLGuidance's tokenizer
once and shares it (third_party/litertlm, patch 0004), so the provider's making, measured once
here (probe), is taken off what the constraint added (SHARED_TOKENIZER=0 keeps it, as stock
LiteRT-LM and iOS would pay it). times.json keeps all three; the last line printed sums them per
kind of pass. A constrained pass the runtime refuses is answered
unconstrained, as the app does (llm.ts), and counted.
"""
import collections, ctypes, json, os, re, statistics, sys, time

import litert_lm

# What replay.ts reads as the runtime's "context window is full" (its CONTEXT_FULL).
CONTEXT_FULL = '\u0001context-window-full'

model, d = sys.argv[1], sys.argv[2]
runs = int(sys.argv[sys.argv.index('--runs') + 1]) if '--runs' in sys.argv else 1
greedy = '--greedy' in sys.argv
prefill = '--no-prefill' not in sys.argv
items = json.load(open(f'{d}/pending.json'))['items']
# --only RE / --skip RE: ask just the prompts whose id matches (or does not), so two models can
# share a bench (run.sh with ASK=ask_mixed.sh: step choice on one model, the rest on the other).
if '--only' in sys.argv:
    items = [it for it in items if re.search(sys.argv[sys.argv.index('--only') + 1], it['id'])]
if '--skip' in sys.argv:
    items = [it for it in items if not re.search(sys.argv[sys.argv.index('--skip') + 1], it['id'])]
path = f'{d}/replies.json'
replies = json.load(open(path)) if os.path.exists(path) else {}

litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
cpu = litert_lm.interfaces.CPU(thread_count=os.cpu_count() or 4)
photos = any(it.get('image') or any(len(t) > 2 for t in it.get('history') or []) for it in items)
# The engine loads the vision encoder up to 280 image tokens a photo unless told more.
most = max([it.get('visual_tokens') or 0 for it in items] + [0])
eng = (litert_lm.Engine(model, backend=cpu, vision_backend=cpu, max_num_tokens=4096,
                        **({'max_vision_tokens_per_image': most} if most > 280 else {})) if photos else
       litert_lm.Engine(model, backend=cpu, max_num_tokens=4096))
times_path = f'{d}/times.json'
timings = json.load(open(times_path)) if os.path.exists(times_path) else {}


def cpu_model():
    # The runner's processor, kept with every time: free runners differ by about 2x on the same
    # bench (webno 0.46 s against 0.82 s a pass, 15 Dec), so timing.py compares like with like.
    try:
        for line in open('/proc/cpuinfo'):
            if line.lower().startswith('model name'):
                return ' '.join(line.split(':', 1)[1].split())
    except OSError:
        pass
    return 'unknown'


cpu_name = cpu_model()
LLG = litert_lm.LiteRtLmConstraintProviderType.LL_GUIDANCE
sampler = litert_lm.SamplerConfig(top_k=1, top_p=1.0, temperature=1.0) if greedy else None
bases = {}
times = []
# A system prompt asked with more than once is worth reading once and keeping.
often = collections.Counter((it['system'], it['max_tokens']) for it in items)
read_once = {}
fast = 0
t_start = time.time()
# Seconds from the start of the pass to its first token (ask_fast, ask_conversation, ask_photo set it).
ttft = [0.0]
# Seconds of the pass not timed: a kept chat's earlier turns read in first (ask_fast, "kept").
untimed = [0.0]
# One system prompt after the other, in the order each first appears.
order = {}
for it in items:
    order.setdefault((it['system'], it['max_tokens']), len(order))
items.sort(key=lambda it: order[(it['system'], it['max_tokens'])])


def conversation(it, history=True, constrained=False):
    """The item's chat, nothing read yet: the system prompt and, for a chat that already holds
    the item's earlier turns, those turns. [constrained]: able to take a response format, as the
    phone's side conversations are (LLGuidance only; enable=False keeps the tool-call constraints
    off, as on the phone, and is then set on the Python object, whose own check wants it)."""
    limit = it['max_tokens'] or 256
    extra = {'constrained_decoding_config': litert_lm.ConstrainedDecodingConfig(enable=False, provider=LLG)} if constrained else {}
    if not (history and it.get('history')):
        c = eng.create_conversation(system_message=it['system'] or None, max_output_tokens=limit,
                                    sampler_config=sampler, **extra)
    else:
        msgs = [{'role': 'system', 'content': it['system']}] if it['system'] else []
        for user, said in it['history']:
            msgs += [{'role': 'user', 'content': user}, {'role': 'assistant', 'content': said}]
        c = eng.create_conversation(messages=msgs, max_output_tokens=limit, sampler_config=sampler, **extra)
    if constrained:
        c.constrained_decoding_config = litert_lm.ConstrainedDecodingConfig(enable=True, provider=LLG)
    return c


def response_format(c):
    """The item's constraint as the package takes it."""
    return (litert_lm.ResponseFormat.json(c['value']) if c['type'] == 'json'
            else litert_lm.ResponseFormat.regex(c['value']))


def conv_once(it, fmt):
    """The item asked once on a conversation of its own, constrained by [fmt] or not:
    (reply, seconds, seconds to the first token, tokens written). The conversation's making is
    timed too: with a response format it makes LLGuidance's provider (the phone makes one per
    side conversation)."""
    t0 = time.time()
    c = conversation(it, constrained=fmt is not None)
    try:
        m = c.send_message(it['prompt'], response_format=fmt) if fmt else c.send_message(it['prompt'])
        secs = time.time() - t0
        try:
            first = c.get_benchmark_info().time_to_first_token_in_second
        except Exception:  # pylint: disable=broad-exception-caught
            first = 0.0
    finally:
        c.close()
    text = ''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m)
    return text, secs, first, written_tokens(text)


def written_tokens(text):
    """How many tokens the reply is (the model's own tokenizer)."""
    try:
        return len(eng.tokenize(text)) if text else 0
    except Exception:  # pylint: disable=broad-exception-caught
        return 0


# Per kind of constrained pass: the times and tokens written both ways, and refusals.
held = collections.defaultdict(lambda: {'n': 0, 'c': [], 'f': [], 'cd': [], 'fd': [], 'same': 0, 'refused': 0})


# Each constrained item is asked through a Conversation, which reads the whole system prompt
# again (the sorter's 2,500 tokens: 10-14 s on a runner): asking every one unconstrained too made
# the decide bench outrun its 3 hours. The unconstrained comparison is asked for the first item of
# each kind and then every COMPARE_EVERY-th; the others take the kind's median difference so far.
COMPARE_EVERY = int(os.environ.get('COMPARE_EVERY', '4'))


def ask_constrained(it, n):
    """A constrained item (see the module's note): (reply, seconds as on the phone, ttft, timing
    extras), or raises RuntimeError when it does not fit at all (the context is full)."""
    c = it['constraint']
    k = held[c['kind']]
    k['n'] += 1
    compare = (k['n'] - 1) % COMPARE_EVERY == 0
    # Asked in turn both ways, which first alternating, so neither is always the warm one.
    order = ([True, False] if n % 2 == 0 else [False, True]) if compare else [True]
    got = {}
    for on in order:
        try:
            got[on] = conv_once(it, response_format(c) if on else None)
        except RuntimeError as e:
            got[on] = e
    con = got[True]
    if isinstance(con, Exception) and not compare:
        got[False] = conv_once(it, None)  # raises when it does not fit even unconstrained
    free = got.get(False)
    if isinstance(free, Exception):
        raise free  # does not fit even unconstrained: the context is full (handled as before)
    if isinstance(con, Exception):
        # The runtime refused the constraint: answered unconstrained, as the app does.
        k['refused'] += 1
        print(f"constraint refused for {it['id']} ({c['kind']}): {str(con)[-200:]}", flush=True)
        con = free
    if free is not None:
        k['c'].append(con[1])
        k['f'].append(free[1])
        k['cd'].append(con[3])
        k['fd'].append(free[3])
        k['same'] += con[0].strip() == free[0].strip()
    diffs = [a - b for a, b in zip(k['c'], k['f'])]
    added = (con[1] - free[1]) if free is not None else (statistics.median(diffs) if diffs else 0.0)
    added -= provider_made[0]
    t0 = time.time()
    ttft[0] = 0.0
    fast = ask_fast(it) if prefill else None
    fast_secs, fast_ttft = time.time() - t0, ttft[0]
    if fast is None:
        # Asked through the Conversation before constraints too: the constrained time as it is.
        secs, first = con[1], con[2]
    else:
        secs = max(0.01, fast_secs + added)
        first = max(0.0, fast_ttft + added)
    extras = {'constrained': c['kind'], 'c_secs': round(con[1], 3),
              'f_secs': round(free[1], 3) if free is not None else None,
              'fast_secs': round(fast_secs, 3) if fast is not None else None,
              'c_decode': con[3], 'f_decode': free[3] if free is not None else None}
    return con[0], secs, first, extras


def preface(conv):
    """The system prompt as the chat template writes it (the C API has it; the package's
    Conversation does not pass it on)."""
    fn = conv._lib.litert_lm_conversation_render_preface_to_string  # pylint: disable=protected-access
    fn.restype = ctypes.c_int
    fn.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_char_p)]
    out = ctypes.c_char_p()
    if fn(conv._ptr, ctypes.byref(out)) != 0 or not out.value:  # pylint: disable=protected-access
        return ''
    return out.value.decode('utf-8')


def reader(it):
    """A Session that has read the item's system prompt, with that text; None when it can't be
    made (then the Conversation is asked, as before)."""
    key = (it['system'], it['max_tokens'])
    if key not in read_once:
        read_once[key] = None
        try:
            c = conversation(it, history=False)
            text = preface(c)
            c.close()
            if text:
                s = eng.create_session(apply_prompt_template=False, sampler_config=sampler,
                                       max_output_tokens=it['max_tokens'] or 256)
                s.run_prefill([text])
                read_once[key] = (s, text)
        except Exception as e:  # pylint: disable=broad-exception-caught
            print(f'no kept session for a system prompt ({e}); asking the conversation', flush=True)
    return read_once[key]


def history_end(it):
    """Where the item's earlier turns end in its text (the chat template's own rendering): the
    text of two different messages after them is the same up to there."""
    a, b = conversation(it), conversation(it)
    try:
        x, y = a.render_message_to_string('\u0001'), b.render_message_to_string('\u0002')
    finally:
        a.close()
        b.close()
    n = 0
    while n < min(len(x), len(y)) and x[n] == y[n]:
        n += 1
    return n


def ask_fast(it):
    """The reply through the kept Session, or None when this item's text does not start with
    the system prompt as the Session read it."""
    kept = reader(it) if it['system'] and often[(it['system'], it['max_tokens'])] > 1 else None
    if not kept:
        return None
    session, start = kept
    c = conversation(it)
    whole = c.render_message_to_string(it['prompt'])
    c.close()
    if not whole.startswith(start) or len(whole) == len(start):
        return None
    # The earlier turns must be in the text (the template writes them between the two).
    if any(said.strip() not in whole for _, said in it.get('history') or []):
        return None
    s = session.clone()
    try:
        rest = whole[len(start):]
        # A chat that goes on ("kept"): the phone holds its earlier turns already and reads only
        # the new message, so the turns are read here before the clock starts (the same tokens in
        # the same order, read in two steps as the phone's kept chat reads them).
        if it.get('kept') and it.get('history'):
            cut = history_end(it) - len(start)
            if 0 < cut < len(rest):
                t_hist = time.time()
                s.run_prefill([rest[:cut]])
                untimed[0] = time.time() - t_hist
                rest = rest[cut:]
        t0 = time.time()
        s.run_prefill([rest])
        # Streamed: at the token limit the text so far is the reply, as the Conversation gives it.
        parts = []
        for r in s.run_decode_async():
            if not parts:
                ttft[0] = time.time() - t0
            parts.extend(r.texts)
        return ''.join(parts)
    finally:
        s.close()


def ask_conversation(it):
    key = (it['system'], it['max_tokens'])
    if not it.get('history') and key not in bases:
        bases[key] = conversation(it)
    c = conversation(it) if it.get('history') else bases[key].clone()
    m = c.send_message(it['prompt'])
    try:
        ttft[0] = c.get_benchmark_info().time_to_first_token_in_second
    except Exception:  # pylint: disable=broad-exception-caught
        ttft[0] = 0.0
    c.close()
    return ''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m)


def shrunk(spec, edge, n):
    """The photo the model is handed: the part asked for (if any), no larger than edge px."""
    from PIL import Image  # pylint: disable=import-outside-toplevel
    name, _, part = spec.partition('#')
    img = Image.open(os.path.join(d, name)).convert('RGB')
    if part:
        x, y, w, h = (float(v) for v in part.split(','))
        img = img.crop((int(x * img.width), int(y * img.height),
                        max(int(x * img.width) + 1, int((x + w) * img.width)),
                        max(int(y * img.height) + 1, int((y + h) * img.height))))
    img.thumbnail((edge, edge), Image.BILINEAR)
    out = os.path.join(d, 'model-input', f'{n}.jpg')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, quality=90)
    return out


def with_photos(text, image, edge, tag):
    """A user message: its photos first, then the words (the app's order)."""
    specs = [image] if isinstance(image, str) else list(image or [])
    if not specs:
        return text
    return [{'type': 'image', 'path': shrunk(s, edge, f'{tag}-{i}')} for i, s in enumerate(specs)] + [
        {'type': 'text', 'text': text}]


def ask_photo(it, n, fmt=None):
    """An item with photos, through the Conversation: (reply, tokens read, tokens written).
    [fmt]: the item's constraint (made able to take it, as conversation() does)."""
    edge = it.get('edge') or 768
    msgs = [{'role': 'system', 'content': it['system']}] if it['system'] else []
    for k, turn in enumerate(it.get('history') or []):
        msgs += [{'role': 'user', 'content': with_photos(turn[0], turn[2] if len(turn) > 2 else None, edge, f'{n}-h{k}')},
                 {'role': 'assistant', 'content': turn[1]}]
    extra = {'constrained_decoding_config': litert_lm.ConstrainedDecodingConfig(enable=False, provider=LLG)} if fmt else {}
    c = eng.create_conversation(messages=msgs or None, max_output_tokens=it['max_tokens'] or 256,
                                sampler_config=sampler, visual_token_budget=it.get('visual_tokens'), **extra)
    if fmt:
        c.constrained_decoding_config = litert_lm.ConstrainedDecodingConfig(enable=True, provider=LLG)
    try:
        message = {'role': 'user', 'content': with_photos(it['prompt'], it.get('image'), edge, f'{n}-q')}
        m = c.send_message(message, response_format=fmt) if fmt else c.send_message(message)
        try:
            b = c.get_benchmark_info()
            read, written = b.last_prefill_token_count, b.last_decode_token_count
            ttft[0] = b.time_to_first_token_in_second
        except Exception:  # pylint: disable=broad-exception-caught
            read = written = 0
        text = ''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m)
        return text, read, written
    finally:
        c.close()


def let_go(key):
    """Closes what was kept for an earlier system prompt (only one is held at a time)."""
    b = bases.pop(key, None)
    if b is not None:
        b.close()
    kept = read_once.pop(key, None)
    if kept:
        kept[0].close()


# What making the response format's provider costs (probe), taken off each constrained pass's added
# time when the phone shares the tokenizer (patch 0004).
provider_made = [0.0]
SHARED_TOKENIZER = os.environ.get('SHARED_TOKENIZER', '1') != '0'


def probe():
    """What a response format costs before any token: a conversation made with LLGuidance's
    provider against one made without (nothing read), then one letter asked on each, constrained
    and not, five times each, alternating. Printed once, for the bench's notes."""
    it = {'system': 'Reply with one letter.', 'max_tokens': 2, 'prompt': 'A or B?'}
    made = {True: [], False: []}
    asked = {True: [], False: []}
    for k in range(10):
        on = k % 2 == 0
        t0 = time.time()
        c = conversation(it, constrained=on)
        made[on].append(time.time() - t0)
        c.close()
        t0 = time.time()
        conv_once(it, response_format({'type': 'regex', 'value': '[AB]'}) if on else None)
        asked[on].append(time.time() - t0)
    ms = lambda xs: round(1000 * statistics.median(xs))
    print(f'probe: conversation made in {ms(made[True])} ms with the response format, {ms(made[False])} ms '
          f'without; a one-letter pass {ms(asked[True])} ms constrained, {ms(asked[False])} ms not '
          f'(medians of 5, {cpu_name})', flush=True)
    if SHARED_TOKENIZER:
        provider_made[0] = max(0.0, statistics.median(made[True]) - statistics.median(made[False]))
        print(f'probe: {ms([provider_made[0]])} ms taken off each constrained pass (the phone shares the tokenizer)', flush=True)


if any(it.get('constraint') for it in items):
    try:
        probe()
    except Exception as e:  # pylint: disable=broad-exception-caught
        print(f'probe failed: {e}', flush=True)

current = None
for n, it in enumerate(items):
    key = (it['system'], it['max_tokens'])
    if key != current:
        if current is not None:
            let_go(current)
        current = key
    out = []
    for _ in range(runs):
        t0 = time.time()
        ttft[0] = 0.0
        untimed[0] = 0.0
        if photos and it.get('constraint'):
            # Constrained, through the Conversation as every item of a bench with photos is: its
            # time is the constrained one; the unconstrained one is kept beside it.
            c = it['constraint']
            k = held[c['kind']]
            k['n'] += 1
            try:
                t_f = time.time()
                f_reply, _, f_written = ask_photo(it, n)
                f_secs = time.time() - t_f
                t0 = time.time()
                ttft[0] = 0.0
                try:
                    reply, read, written = ask_photo(it, n, response_format(c))
                except RuntimeError as e:
                    k['refused'] += 1
                    print(f"constraint refused for {it['id']} ({c['kind']}): {str(e)[-200:]}", flush=True)
                    reply, read, written = f_reply, 0, f_written
                secs = time.time() - t0
                k['c'].append(secs)
                k['f'].append(f_secs)
                k['cd'].append(written_tokens(reply))
                k['fd'].append(written_tokens(f_reply))
                k['same'] += reply.strip() == f_reply.strip()
            except RuntimeError as e:
                reply, read, written, secs, f_secs = f'[error: {str(e)[-160:]}]', 0, 0, time.time() - t0, 0
            timings[it['id']] = {'secs': round(secs, 2), 'prefill': read, 'decode': written, 'ttft': round(ttft[0], 2), 'cpu': cpu_name,
                                 'constrained': c['kind'], 'c_secs': round(secs, 3), 'f_secs': round(f_secs, 3)}
            out.append(reply)
        elif photos:
            try:
                reply, read, written = ask_photo(it, n)
            except RuntimeError as e:  # a size the model file cannot do: kept as the reply, the bench goes on
                reply, read, written = f'[error: {str(e)[-160:]}]', 0, 0
            timings[it['id']] = {'secs': round(time.time() - t0, 2), 'prefill': read, 'decode': written, 'ttft': round(ttft[0], 2), 'cpu': cpu_name}
            out.append(reply)
        elif it.get('constraint'):
            try:
                reply, secs, first, extras = ask_constrained(it, n)
            except RuntimeError:
                # Does not fit beside the system prompt even unconstrained: as below.
                print(f"prefill failed for {it['id']}: system {len(it['system'] or '')} chars, "
                      f"prompt {len(it['prompt'])} chars, {len(it.get('history') or [])} turns", flush=True)
                reply, secs, first, extras = CONTEXT_FULL, time.time() - t0, 0.0, {}
            out.append(reply)
            timings[it['id']] = {'secs': round(secs, 2), 'prefill': 0, 'decode': 0, 'ttft': round(first, 2), 'cpu': cpu_name, **extras}
        else:
            try:
                reply = ask_fast(it) if prefill else None
            except RuntimeError:
                # The prompt did not fit beside the system prompt (the runtime says no more than
                # "prefill failed"). Kept as the reply, as the phone's runtime error is: replay.ts
                # turns it into the app's own context-full error, and the app asks again leaner
                # (decide.ts: the next sort level), as it does on a phone.
                print(f"prefill failed for {it['id']}: system {len(it['system'] or '')} chars, "
                      f"prompt {len(it['prompt'])} chars, {len(it.get('history') or [])} turns", flush=True)
                reply, full = CONTEXT_FULL, True
            else:
                full = False
            fast += reply is not None and not full
            out.append(reply if full else ask_conversation(it) if reply is None else reply)
            # Seconds only (the lookup bench's time per case); the token counts are the photos'.
            timings[it['id']] = {'secs': round(time.time() - t0 - untimed[0], 2), 'prefill': 0, 'decode': 0, 'ttft': round(ttft[0], 2), 'cpu': cpu_name}
        times.append(time.time() - t0)
    replies[it['id']] = out if runs > 1 else out[0]
    json.dump(replies, open(path, 'w'), ensure_ascii=False)
    json.dump(timings, open(times_path, 'w'))
    if (n + 1) % 100 == 0:
        print(f'  {n + 1}/{len(items)} after {time.time() - t_start:.0f} s', flush=True)
print(f'asked {len(items)} x {runs}, median {statistics.median(times) if times else 0:.2f} s'
      f' ({fast} with the system prompt already read)', flush=True)
# Constrained passes, per kind: the same pass asked both ways side by side on this runner.
med = lambda xs: statistics.median(xs) if xs else 0
for kind, k in sorted(held.items()):
    deltas = [a - b for a, b in zip(k['c'], k['f'])]
    print(f"constrained {kind}: {k['n']} passes ({len(k['c'])} compared), median {med(k['c']):.3f} s constrained against "
          f"{med(k['f']):.3f} s unconstrained (median difference {med(deltas):+.3f} s, "
          f"{med(deltas) - provider_made[0]:+.3f} s with the tokenizer shared), "
          f"tokens written {med(k['cd'])} against {med(k['fd'])} (mean {statistics.fmean(k['cd']) if k['cd'] else 0:.2f} "
          f"against {statistics.fmean(k['fd']) if k['fd'] else 0:.2f}), same reply {k['same']} of {len(k['c'])}, refused {k['refused']}, {cpu_name}",
          flush=True)
# The kept chats are closed before the engine goes: left open, the engine's own clean-up crashed
# at exit (a segmentation fault after the replies were written), which failed the bench.
for b in bases.values():
    b.close()
for kept in read_once.values():
    if kept:
        kept[0].close()
sys.stdout.flush()
os._exit(0)
