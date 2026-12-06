"""Shared drawing, speech and encoding helpers for the Sidekick test videos (scripts/video-fixtures).

Everything is deterministic: fixed seeds, fixed fonts, espeak-ng for speech. A scene is a function
draw(t) -> PIL.Image (1280x720 RGB); build() renders it at FPS, mixes the narration at the times
the truth file gives, and encodes MP4 + SRT.
"""
import json, math, os, random, shutil, subprocess, sys, wave
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720
HERE = Path(__file__).resolve().parent.parent
FONT_DIRS = ['/usr/share/fonts/truetype/dejavu', '/usr/share/fonts/dejavu', '/Library/Fonts', 'C:/Windows/Fonts']


def font_path(bold=True, serif=False, mono=False):
    name = ('DejaVuSansMono' if mono else 'DejaVuSerif' if serif else 'DejaVuSans') + ('-Bold' if bold else '') + '.ttf'
    for d in FONT_DIRS:
        p = Path(d) / name
        if p.exists():
            return str(p)
    sys.exit(f'font {name} not found: install fonts-dejavu-core (the generator needs DejaVu)')


@lru_cache(maxsize=None)
def font(size, bold=True, serif=False, mono=False):
    return ImageFont.truetype(font_path(bold, serif, mono), size)


def clamp01(x):
    return 0.0 if x < 0 else 1.0 if x > 1 else x


def ramp(t, t0, t1):
    """0 before t0, 1 after t1, smooth between."""
    x = clamp01((t - t0) / max(1e-9, t1 - t0))
    return x * x * (3 - 2 * x)


def lerp(a, b, x):
    return a + (b - a) * x


def lerp2(p, q, x):
    return (lerp(p[0], q[0], x), lerp(p[1], q[1], x))


def mix(c1, c2, x):
    return tuple(int(lerp(a, b, x)) for a, b in zip(c1, c2))


def between(t, a, b):
    return a <= t < b


def text_c(d, xy, s, f, fill, anchor='mm'):
    d.text(xy, s, font=f, fill=fill, anchor=anchor)


def vgrad(w, h, top, bottom):
    a = np.linspace(0, 1, h)[:, None, None]
    top, bottom = np.array(top)[None, None, :], np.array(bottom)[None, None, :]
    arr = (top + (bottom - top) * a).astype('uint8')
    return Image.fromarray(np.repeat(arr, w, axis=1), 'RGB')


def sprite(w, h, fn):
    """RGBA sprite drawn by fn(ImageDraw) on a transparent canvas (4x supersampled for soft edges)."""
    big = Image.new('RGBA', (w * 4, h * 4), (0, 0, 0, 0))

    class S:  # scaled drawing proxy
        def __init__(s, d):
            s.d = d

        def _p(s, xy):
            return [v * 4 for v in xy] if isinstance(xy[0], (int, float)) else [(x * 4, y * 4) for x, y in xy]

        def ellipse(s, xy, **k):
            s.d.ellipse(s._p(xy), **_wk(k))

        def rectangle(s, xy, **k):
            s.d.rectangle(s._p(xy), **_wk(k))

        def rounded_rectangle(s, xy, radius=0, **k):
            s.d.rounded_rectangle(s._p(xy), radius=radius * 4, **_wk(k))

        def polygon(s, xy, **k):
            s.d.polygon(s._p(xy), **_wk(k))

        def line(s, xy, fill=None, width=1, **k):
            s.d.line(s._p(xy), fill=fill, width=int(width * 4), **k)

        def arc(s, xy, a, b, **k):
            s.d.arc(s._p(xy), a, b, **_wk(k))

    def _wk(k):
        if 'width' in k:
            k = dict(k, width=int(k['width'] * 4))
        return k

    fn(S(ImageDraw.Draw(big)))
    return big.resize((w, h), Image.LANCZOS)


def paste(img, spr, cx, cy, angle=0.0, scale=1.0, alpha=1.0):
    """Paste an RGBA sprite centred at (cx, cy), rotated (degrees, counter-clockwise) and scaled."""
    s = spr
    if scale != 1.0:
        s = s.resize((max(1, int(s.width * scale)), max(1, int(s.height * scale))), Image.BICUBIC)
    if angle:
        s = s.rotate(angle, resample=Image.BICUBIC, expand=True)
    if alpha < 1.0:
        a = s.getchannel('A').point(lambda v: int(v * alpha))
        s = s.copy()
        s.putalpha(a)
    img.paste(s, (int(cx - s.width / 2), int(cy - s.height / 2)), s)


def shadow(img, box, blur_alpha=70, off=(8, 10)):
    ov = Image.new('RGBA', img.size, (0, 0, 0, 0))
    x0, y0, x1, y1 = box
    ImageDraw.Draw(ov).ellipse((x0 + off[0], y0 + off[1], x1 + off[0], y1 + off[1]), fill=(0, 0, 0, blur_alpha))
    img.paste(ov, (0, 0), ov)


# ------------------------------------------------------------------------------------------ props

SKIN = (224, 172, 135)
SKIN_D = (196, 140, 106)


def hand_sprite(size=260):
    """A hand seen from above, fingers pointing up, with a sleeve at the bottom (a fist-ish grip)."""
    def f(d):
        s = size
        d.rounded_rectangle((s * .30, s * .70, s * .70, s * 1.0), radius=s * .05, fill=(70, 90, 140))
        d.ellipse((s * .26, s * .38, s * .74, s * .84), fill=SKIN, outline=SKIN_D, width=2)
        for i, x in enumerate((.28, .40, .52, .64)):
            top = .12 + (0.05 if i in (0, 3) else 0)
            d.rounded_rectangle((s * x, s * top, s * (x + .10), s * .56), radius=s * .05, fill=SKIN, outline=SKIN_D, width=2)
        d.rounded_rectangle((s * .66, s * .40, s * .86, s * .56), radius=s * .05, fill=SKIN, outline=SKIN_D, width=2)
    return sprite(size, size, f)


def keys_sprite(size=160):
    """A ring with three keys (gold, silver, brass) and a small red fob."""
    def f(d):
        s = size
        cx, cy = s * .5, s * .22
        d.ellipse((cx - s * .13, cy - s * .13, cx + s * .13, cy + s * .13), outline=(150, 150, 160), width=3)
        for ang, col, ln in ((-28, (212, 175, 55), .62), (0, (200, 205, 215), .70), (28, (181, 142, 60), .58)):
            kx = cx + math.sin(math.radians(ang)) * s * .12
            ky = cy + math.cos(math.radians(ang)) * s * .12
            ex = kx + math.sin(math.radians(ang)) * s * ln * .5
            ey = ky + math.cos(math.radians(ang)) * s * ln
            d.line((kx, ky, ex, ey), fill=col, width=int(s * .055))
            d.ellipse((kx - s * .06, ky - s * .06, kx + s * .06, ky + s * .06), fill=col, outline=(90, 90, 90), width=1)
            for j in range(1, 4):
                px = kx + (ex - kx) * (.55 + .13 * j)
                py = ky + (ey - ky) * (.55 + .13 * j)
                d.rectangle((px, py - s * .02, px + s * .05, py + s * .02), fill=col)
        d.rounded_rectangle((cx - s * .06, cy - s * .30, cx + s * .06, cy - s * .12), radius=s * .03, fill=(200, 40, 40))
    return sprite(size, size, f)


@lru_cache(maxsize=None)
def _hand():
    return hand_sprite()


@lru_cache(maxsize=None)
def _keys():
    return keys_sprite()


def draw_hand(img, x, y, angle=0.0, scale=1.0):
    paste(img, _hand(), x, y, angle, scale)


def draw_keys(img, x, y, angle=0.0, scale=1.0, alpha=1.0):
    paste(img, _keys(), x, y, angle, scale, alpha)


# ------------------------------------------------------------------------------------------ truth

def load_truth(video_id):
    return json.loads((HERE / 'truth' / f'{video_id}.json').read_text())


def srt_time(s):
    ms = int(round(s * 1000))
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}'


def write_srt(truth, path):
    lines = []
    for i, sp in enumerate((s for s in truth['speech'] if s.get('caption', True)), 1):
        lines += [str(i), f"{srt_time(sp['t'])} --> {srt_time(sp['t1'])}", sp['text'], '']
    Path(path).write_text('\n'.join(lines))


# ------------------------------------------------------------------------------------------ audio

def say(text, voice, speed, out):
    subprocess.run(['espeak-ng', '-v', voice, '-s', str(speed), '-w', str(out), text], check=True)


def read_wav(path):
    with wave.open(str(path)) as w:
        data = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype('float32') / 32768
        return data, w.getframerate()


def mix_speech(truth, workdir, out_wav, sr=22050):
    """Places each narration line at its time (espeak-ng, deterministic) in one mono track."""
    dur = truth['duration']
    track = np.zeros(int(dur * sr) + sr, dtype='float32')
    for i, sp in enumerate(truth['speech']):
        wavp = Path(workdir) / f'say_{i}.wav'
        say(sp['text'], sp.get('voice', 'en-gb'), sp.get('speed', 150), wavp)
        data, rate = read_wav(wavp)
        if rate != sr:
            sys.exit(f'espeak-ng wrote {rate} Hz, expected {sr}')
        a = int(sp['t'] * sr)
        track[a:a + len(data)] += data * sp.get('gain', 0.9)
    pcm = (np.clip(track[: int(dur * sr)], -1, 1) * 32767).astype('<i2')
    with wave.open(str(out_wav), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def measure_speech(truth, workdir):
    """Length of each narration line in seconds (for checking truth files against espeak-ng)."""
    out = []
    for i, sp in enumerate(truth['speech']):
        p = Path(workdir) / f'm_{i}.wav'
        say(sp['text'], sp.get('voice', 'en-gb'), sp.get('speed', 150), p)
        d, r = read_wav(p)
        out.append(len(d) / r)
    return out


# ------------------------------------------------------------------------------------------ encode

def build(video_id, draw, out_dir, fps=None, crf=23, only=None):
    """Renders draw(t) for the whole video and encodes out_dir/<id>.mp4 (+ .en.srt)."""
    truth = load_truth(video_id)
    fps = fps or int(os.environ.get('FPS', truth.get('fps', 30)))
    dur = truth['duration']
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    work = out_dir / f'.work-{video_id}'
    work.mkdir(exist_ok=True)
    wav = work / 'speech.wav'
    mix_speech(truth, work, wav)
    write_srt(truth, out_dir / f'{video_id}.en.srt')
    mp4 = out_dir / f'{video_id}.mp4'
    cmd = ['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-',
           '-i', str(wav), '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', str(crf),
           '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-t', str(dur), '-movflags', '+faststart', str(mp4)]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    n = int(dur * fps)
    for i in range(n):
        img = draw(i / fps)
        assert img.size == (W, H), img.size
        p.stdin.write(img.convert('RGB').tobytes())
    p.stdin.close()
    if p.wait() != 0:
        sys.exit(f'ffmpeg failed for {video_id}')
    shutil.rmtree(work, ignore_errors=True)
    return mp4


def frame_at(draw, t):
    return draw(t).convert('RGB')
