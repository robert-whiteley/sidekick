#!/usr/bin/env python3
"""Checks built videos against their truth files, so a fixture cannot drift unnoticed.

  python3 verify.py OUT_DIR [SK-DESK-01 ...]     check (exit 1 on any failure)
  python3 verify.py OUT_DIR --update             rewrite checkpoints.json from the built videos

For each video: size and length, speech starting at the times in truth/<id>.json (silence
detection, 0.5 s), and the picture at each checkpoint second compared with a stored 32x18
brightness grid (mean difference under 7 of 255: tolerant of codec and font versions, not of a
sign appearing a second late or the wrong scene).
"""
import json, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
GRIDS = HERE / 'checkpoints.json'
TOL = 7.0


def run(*a):
    return subprocess.run(a, capture_output=True, text=True)


def grid(mp4, t):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t), '-i', str(mp4), '-frames:v', '1', '-vf', 'scale=32:18:flags=area,format=gray',
                        '-f', 'rawvideo', '-'], capture_output=True)
    if len(p.stdout) != 32 * 18:
        raise RuntimeError(f'no frame at {t}s of {mp4}')
    return list(p.stdout)


def probe(mp4):
    p = run('ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', str(mp4))
    j = json.loads(p.stdout)
    kinds = {s['codec_type'] for s in j['streams']}
    v = next(s for s in j['streams'] if s['codec_type'] == 'video')
    return float(j['format']['duration']), v['width'], v['height'], 'audio' in kinds


def speech_onsets(mp4):
    """Seconds at which sound starts after at least 0.6 s of quiet."""
    p = run('ffmpeg', '-v', 'info', '-i', str(mp4), '-af', 'silencedetect=noise=-40dB:d=0.6', '-vn', '-f', 'null', '-')
    ends = [float(x) for x in re.findall(r'silence_end: ([0-9.]+)', p.stderr)]
    starts = [float(x) for x in re.findall(r'silence_start: ([0-9.]+)', p.stderr)]
    first = [0.0] if not starts or starts[0] > 0.3 else []
    return first + ends


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    out = Path(argv[1])
    update = '--update' in argv
    ids = [a for a in argv[2:] if not a.startswith('--')] or sorted(p.stem for p in (HERE / 'truth').glob('*.json'))
    stored = json.loads(GRIDS.read_text()) if GRIDS.exists() else {}
    bad = 0
    for vid in ids:
        truth = json.loads((HERE / 'truth' / f'{vid}.json').read_text())
        mp4 = out / f'{vid}.mp4'
        if not mp4.exists():
            print(f'FAIL {vid}: {mp4} not built')
            bad += 1
            continue
        dur, w, h, audio = probe(mp4)
        errs = []
        if (w, h) != (1280, 720):
            errs.append(f'size {w}x{h}')
        if abs(dur - truth['duration']) > 0.5:
            errs.append(f'duration {dur:.1f} vs {truth["duration"]}')
        if not audio:
            errs.append('no audio')
        else:
            on = speech_onsets(mp4)
            for sp in truth['speech']:
                if not any(abs(o - sp['t']) <= 0.5 for o in on):
                    errs.append(f'no speech starting near {sp["t"]} s (onsets {[round(o, 1) for o in on]})')
        if update:
            stored[vid] = {str(t): bytes(grid(mp4, t)).hex() for t in truth['checkpoints']}
        else:
            for t in truth['checkpoints']:
                want = stored.get(vid, {}).get(str(t))
                if want is None:
                    errs.append(f'no stored grid at {t} s (run --update)')
                    continue
                got = grid(mp4, t)
                diff = sum(abs(a - b) for a, b in zip(got, bytes.fromhex(want))) / len(got)
                if diff > TOL:
                    errs.append(f'picture at {t} s differs from the stored grid by {diff:.1f}')
        print(('FAIL ' if errs else 'ok   ') + vid + ('' if not errs else ': ' + '; '.join(errs)))
        bad += bool(errs)
    if update:
        GRIDS.write_text(json.dumps(stored, indent=1, sort_keys=True) + '\n')
        print(f'wrote {GRIDS}')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main(sys.argv)
