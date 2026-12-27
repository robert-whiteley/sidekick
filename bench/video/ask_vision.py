"""Asks the app's chat model the video bench's questions with pictures, on the CPU through
LiteRT-LM's Python package (the app's runtime, same version).

    python ask_vision.py MODEL.litertlm VIDEO_DIR BENCH_DIR [--runs N]

BENCH_DIR/pending.json holds {"items": [{id, prompt, system, max_tokens, images: [{video, t, crop?}]}]},
written by video.ts. Each image is cut from VIDEO_DIR/<video>.mp4 at second t (ffmpeg), 768 px on
its long edge like the app's answer pass (a crop is cut from the full frame first, so a small sign
is read at full size), and sent with the prompt in one message. Replies go to replies.json, a list
per question when --runs is more than 1.
"""
import json, os, statistics, subprocess, sys, time

import litert_lm

model, vdir, d = sys.argv[1], sys.argv[2], sys.argv[3]
runs = int(sys.argv[sys.argv.index('--runs') + 1]) if '--runs' in sys.argv else 1
items = json.load(open(f'{d}/pending.json'))['items']
path = f'{d}/replies.json'
replies = json.load(open(path)) if os.path.exists(path) else {}
os.makedirs(f'{d}/frames', exist_ok=True)


def frame(img):
    c = img.get('crop')
    name = f"{img['video']}-{img['t']}" + (f"-c{c['x']}-{c['y']}-{c['w']}-{c['h']}" if c else '') + '.jpg'
    out = f'{d}/frames/{name}'
    if not os.path.exists(out):
        vf = []
        if c:
            vf.append(f"crop=iw*{c['w']}:ih*{c['h']}:iw*{c['x']}:ih*{c['y']}")
        vf.append("scale='if(gt(iw,ih),768,-2)':'if(gt(iw,ih),-2,768)'")
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', str(img['t']), '-i', f"{vdir}/{img['video']}.mp4",
                        '-frames:v', '1', '-vf', ','.join(vf), '-q:v', '3', out], check=True)
    return os.path.abspath(out)


litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
cpu = litert_lm.interfaces.CPU(thread_count=os.cpu_count() or 4)
# Without a vision backend the first picture stops the run ("Vision executor should not be null").
eng = litert_lm.Engine(model, backend=cpu, vision_backend=cpu, max_num_tokens=4096,
                       max_num_images=3, max_vision_tokens_per_image=280)
times = []
for n, it in enumerate(items):
    content = [{'type': 'image', 'path': frame(i)} for i in it['images']] + [{'type': 'text', 'text': it['prompt']}]
    out = []
    for _ in range(runs):
        t0 = time.time()
        c = eng.create_conversation(system_message=it['system'] or None, max_output_tokens=it['max_tokens'] or 140,
                                    visual_token_budget=140)
        m = c.send_message({'role': 'user', 'content': content})
        c.close()
        out.append(''.join(p.get('text', '') for p in m['content']) if isinstance(m, dict) else str(m))
        times.append(time.time() - t0)
    replies[it['id']] = out if runs > 1 else out[0]
    json.dump(replies, open(path, 'w'), ensure_ascii=False)
    if (n + 1) % 10 == 0:
        print(f'  {n + 1}/{len(items)}', flush=True)
print(f'asked {len(items)} x {runs}, median {statistics.median(times) if times else 0:.1f} s per answer', flush=True)
