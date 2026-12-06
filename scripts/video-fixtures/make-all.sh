#!/usr/bin/env bash
# Builds the Sidekick test videos on the laptop. Nothing here is committed as media: the
# generator, the truth files (truth/*.json) and the picture checkpoints (checkpoints.json) are.
#
#   scripts/video-fixtures/make-all.sh                 all videos but the 2 h soak, into ./out
#   scripts/video-fixtures/make-all.sh SK-DESK-01 ...  only these (also: variants, soak)
#   OUT=/some/dir FPS=30 scripts/video-fixtures/make-all.sh
#
# Needs: python3 with Pillow and numpy (pip install pillow numpy), ffmpeg with libfreetype and
# libx264, espeak-ng, the DejaVu fonts (fonts-dejavu-core).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
export OUT=${OUT:-$PWD/out}
mkdir -p "$OUT"
need() { command -v "$1" >/dev/null || { echo "missing: $1 ($2)" >&2; exit 1; }; }
need ffmpeg "apt install ffmpeg"; need espeak-ng "apt install espeak-ng"; need python3 "install Python 3"
python3 -c "import PIL, numpy" 2>/dev/null || { echo "missing: pip install pillow numpy" >&2; exit 1; }

ALL=(SK-WALK-01 SK-DESK-01 SK-KEYS-01 SK-SIGNS-01 SK-TREES-01 SK-COUNT-01 variants)
want=("$@"); [ ${#want[@]} -eq 0 ] && want=("${ALL[@]}")

for v in "${want[@]}"; do
  case "$v" in
    SK-WALK-01) "$HERE/make-sk-walk-01.sh" ;;
    SK-DESK-01|SK-KEYS-01|SK-SIGNS-01|SK-TREES-01|SK-COUNT-01) python3 "$HERE/build.py" build "$v" "$OUT" ;;
    variants)
      [ -f "$OUT/SK-WALK-01.mp4" ] || "$HERE/make-sk-walk-01.sh"
      cd "$OUT"
      # soft English captions inside the file (local file test)
      ffmpeg -y -v error -i SK-WALK-01.mp4 -i SK-WALK-01.en.srt -c copy -c:s mov_text SK-WALK-01-cc.mp4
      # the same captions as WebVTT (the L-web test page's <track>)
      ffmpeg -y -v error -i SK-WALK-01.en.srt SK-WALK-01.en.vtt
      # no audio, no captions: frames only
      ffmpeg -y -v error -i SK-WALK-01.mp4 -an -c:v copy SK-WALK-01-silent.mp4
      cd - >/dev/null ;;
    soak)
      # SK-SOAK-2H: the 90 s walk looped 80 times (2 h) with a loop counter and clock in the corner.
      [ -f "$OUT/SK-WALK-01.mp4" ] || "$HERE/make-sk-walk-01.sh"
      MONO=$(python3 -c "import sys;sys.path.insert(0,'$HERE');from skvid.lib import font_path;print(font_path(True,False,True))")
      ffmpeg -y -v error -stream_loop 79 -i "$OUT/SK-WALK-01.mp4" -t 7200 \
        -vf "drawtext=fontfile=$MONO:text='LOOP %{eif\:floor(t/90)+1\:d}  T+%{eif\:mod(floor(t)\,90)\:d}s':fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6:x=20:y=20" \
        -c:v libx264 -preset veryfast -crf 24 -c:a copy "$OUT/SK-SOAK-2H.mp4" ;;
    *) echo "unknown: $v" >&2; exit 1 ;;
  esac
done
ls -l "$OUT"/*.mp4 "$OUT"/*.srt
