"""Asks the app's chat model the prompts a bench left pending, on the CPU through LiteRT-LM's
Python package (the app's runtime, same version), and adds the replies to replies.json.

    python ask.py MODEL.litertlm BENCH_DIR [--runs N] [--greedy] [--no-prefill]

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
"""
import collections, ctypes, json, os, statistics, sys, time

import litert_lm

model, d = sys.argv[1], sys.argv[2]
runs = int(sys.argv[sys.argv.index('--runs') + 1]) if '--runs' in sys.argv else 1
greedy = '--greedy' in sys.argv
prefill = '--no-prefill' not in sys.argv
items = json.load(open(f'{d}/pending.json'))['items']
path = f'{d}/replies.json'
replies = json.load(open(path)) if os.path.exists(path) else {}

litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
eng = litert_lm.Engine(model, backend=litert_lm.interfaces.CPU(thread_count=os.cpu_count() or 4),
                       max_num_tokens=4096)
sampler = litert_lm.SamplerConfig(top_k=1, top_p=1.0, temperature=1.0) if greedy else None
bases = {}
times = []
# A system prompt asked with more than once is worth reading once and keeping.
often = collections.Counter((it['system'], it['max_tokens']) for it in items)
read_once = {}
fast = 0
t_start = time.time()
# One system prompt after the other, in the order each first appears.
order = {}
for it in items:
    order.setdefault((it['system'], it['max_tokens']), len(order))
items.sort(key=lambda it: order[(it['system'], it['max_tokens'])])


def conversation(it, history=True):
    """The item's chat, nothing read yet: the system prompt and, for a chat that already holds
    the item's earlier turns, those turns."""
    limit = it['max_tokens'] or 256
    if not (history and it.get('history')):
        return eng.create_conversation(system_message=it['system'] or None, max_output_tokens=limit,
                                       sampler_config=sampler)
    msgs = [{'role': 'system', 'content': it['system']}] if it['system'] else []
    for user, said in it['history']:
        msgs += [{'role': 'user', 'content': user}, {'role': 'assistant', 'content': said}]
    return eng.create_conversation(messages=msgs, max_output_tokens=limit, sampler_config=sampler)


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
        s.run_prefill([whole[len(start):]])
        # Streamed: at the token limit the text so far is the reply, as the Conversation gives it.
        return ''.join(t for r in s.run_decode_async() for t in r.texts)
    finally:
        s.close()


def ask_conversation(it):
    key = (it['system'], it['max_tokens'])
    if not it.get('history') and key not in bases:
        bases[key] = conversation(it)
    c = conversation(it) if it.get('history') else bases[key].clone()
    m = c.send_message(it['prompt'])
    c.close()
    return ''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m)


def let_go(key):
    """Closes what was kept for an earlier system prompt (only one is held at a time)."""
    b = bases.pop(key, None)
    if b is not None:
        b.close()
    kept = read_once.pop(key, None)
    if kept:
        kept[0].close()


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
        reply = ask_fast(it) if prefill else None
        fast += reply is not None
        out.append(ask_conversation(it) if reply is None else reply)
        times.append(time.time() - t0)
    replies[it['id']] = out if runs > 1 else out[0]
    json.dump(replies, open(path, 'w'), ensure_ascii=False)
    if (n + 1) % 100 == 0:
        print(f'  {n + 1}/{len(items)} after {time.time() - t_start:.0f} s', flush=True)
print(f'asked {len(items)} x {runs}, median {statistics.median(times) if times else 0:.2f} s'
      f' ({fast} with the system prompt already read)', flush=True)
# The kept chats are closed before the engine goes: left open, the engine's own clean-up crashed
# at exit (a segmentation fault after the replies were written), which failed the bench.
for b in bases.values():
    b.close()
for kept in read_once.values():
    if kept:
        kept[0].close()
sys.stdout.flush()
os._exit(0)
