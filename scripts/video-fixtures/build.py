#!/usr/bin/env python3
"""Builds Sidekick's generated test videos.

  python3 build.py build SK-DESK-01 [OUT_DIR]     render, narrate and encode one video
  python3 build.py frames SK-DESK-01 OUT_DIR 12 30   PNG stills at those seconds (for a look)
  python3 build.py srt SK-WALK-01 FILE.srt        captions from the truth file
  python3 build.py measure SK-DESK-01 [--write]   how long each narration line really is (--write puts it in the truth file)
Needs Python 3 with Pillow and numpy, ffmpeg, espeak-ng and the DejaVu fonts. See make-all.sh.
"""
import importlib, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from skvid import lib  # noqa: E402

SCENES = {'SK-DESK-01': 'desk', 'SK-KEYS-01': 'keys', 'SK-SIGNS-01': 'signs', 'SK-TREES-01': 'trees', 'SK-COUNT-01': 'count'}


def scene(video_id):
    return importlib.import_module(f'skvid.{SCENES[video_id]}')


def main(argv):
    if len(argv) < 3 or argv[1] not in ('build', 'frames', 'measure', 'srt'):
        sys.exit(__doc__)
    cmd, vid = argv[1], argv[2]
    if cmd in ('build', 'frames') and vid not in SCENES:
        sys.exit(f'{vid} is not drawn by Python (SK-WALK-01 is make-sk-walk-01.sh)')
    mod = scene(vid) if vid in SCENES else None
    if cmd == 'build':
        out = Path(argv[3] if len(argv) > 3 else 'out')
        print(lib.build(vid, mod.draw, out))
    elif cmd == 'frames':
        out = Path(argv[3])
        out.mkdir(parents=True, exist_ok=True)
        for s in argv[4:]:
            p = out / f'{vid}-{float(s):06.2f}.png'
            lib.frame_at(mod.draw, float(s)).save(p)
            print(p)
    elif cmd == 'srt':
        lib.write_srt(lib.load_truth(vid), argv[3])
    else:
        import json, tempfile
        truth = lib.load_truth(vid)
        with tempfile.TemporaryDirectory() as d:
            for sp, n in zip(truth['speech'], lib.measure_speech(truth, d)):
                print(f"{sp['t']:6.2f} +{n:5.2f} = {sp['t'] + n:6.2f}  {sp['text']}")
                sp['t1'] = round(sp['t'] + n, 1)
        if '--write' in argv:
            (lib.HERE / 'truth' / f'{vid}.json').write_text(json.dumps(truth, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main(sys.argv)
