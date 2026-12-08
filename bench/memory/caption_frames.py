"""Gemma 4 E2B writes the structured description of each frame (the prompt in caption-prompt.txt, the
same text as CAPTION_PROMPT in src/memory/caption-logic.ts) on the CPU through LiteRT-LM, as the app does.

    python caption_frames.py MODEL.litertlm FRAMES_DIR OUT.jsonl [--step 2] [--threads 4] [--order SK-WALK-01,SK-KEYS-01]

FRAMES_DIR/<video>/NNNN.jpg is one frame a second (NNNN-1 = second). One line per frame is appended, so
a stopped run carries on where it was. Each line: video, t, reply, secs (wall time of the call),
prompt_tokens, out_tokens (for the Pixel estimate).
"""
import glob, json, os, sys, time
import litert_lm
model, frames, out = sys.argv[1:4]
step = int(sys.argv[sys.argv.index('--step') + 1]) if '--step' in sys.argv else 2
threads = int(sys.argv[sys.argv.index('--threads') + 1]) if '--threads' in sys.argv else 4
prompt = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'caption-prompt.txt')).read().strip()
done = set()
if os.path.exists(out):
    for l in open(out):
        r = json.loads(l); done.add((r['video'], r['t']))
litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
eng = litert_lm.Engine(model, backend=litert_lm.interfaces.CPU(thread_count=threads), max_num_tokens=4096, max_num_images=1,
                       max_vision_tokens_per_image=280, vision_backend=litert_lm.interfaces.CPU(thread_count=threads))
ptok = len(eng.tokenize(prompt))
order = sys.argv[sys.argv.index('--order') + 1].split(',') if '--order' in sys.argv else []
vdirs = sorted(glob.glob(f'{frames}/SK-*'), key=lambda d: (order.index(os.path.basename(d)) if os.path.basename(d) in order else len(order), d))
for vdir in vdirs:
    video = os.path.basename(vdir)
    for i, f in enumerate(sorted(glob.glob(f'{vdir}/*.jpg'))):
        t = i
        if t % step or (video, t) in done: continue
        t0 = time.time()
        c = eng.create_conversation(max_output_tokens=110, visual_token_budget=140)
        m = c.send_message({'role': 'user', 'content': [{'type': 'image', 'path': f}, {'type': 'text', 'text': prompt}]})
        c.close()
        reply = ''.join(p.get('text', '') for p in m['content'])
        rec = dict(video=video, t=t, reply=reply, secs=round(time.time() - t0, 2), prompt_tokens=ptok, out_tokens=len(eng.tokenize(reply)))
        open(out, 'a').write(json.dumps(rec, ensure_ascii=False) + '\n')
