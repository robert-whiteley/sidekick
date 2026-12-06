#!/usr/bin/env bash
# Builds SK-WALK-01: 90 s, 1280x720, with five gates, three signs, four spoken lines and subtitles
# of known times (truth/SK-WALK-01.json). FPS defaults to 30 (a laptop screen filmed by a phone
# bands at 15 fps content). Needs ffmpeg (libfreetype), espeak-ng, python3. Output in $OUT (default out/).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-$PWD/out}
FPS=${FPS:-30}
mkdir -p "$OUT/.work-walk" && cd "$OUT/.work-walk"
FONT=$(python3 -c "import sys;sys.path.insert(0,'$HERE');from skvid.lib import font_path;print(font_path())")
D=90

# --- gates: each crosses the screen right to left in 4 s, starting at these seconds
GATES="8 20 33 47 62"
# --- signs: start second, 6 s each, two lines
sign() { # start line1 line2
  echo "drawbox=x=140:y=180:w=1000:h=300:color=white@1:t=fill:enable='between(t,$1,$1+6)',\
drawtext=fontfile=$FONT:text='$2':fontsize=54:fontcolor=black:x=(w-text_w)/2:y=250:enable='between(t,$1,$1+6)',\
drawtext=fontfile=$FONT:text='$3':fontsize=40:fontcolor=0x222222:x=(w-text_w)/2:y=360:enable='between(t,$1,$1+6)'"
}
S1=$(sign 12 'OAKWOOD PRIMARY SCHOOL' 'Head Teacher\: Mrs J. Hargreaves')
S2=$(sign 38 'PERMIT HOLDERS ONLY' '8AM - 6PM MON - SAT')
S3=$(sign 70 'GREENFIELD DENTAL' 'Tel 0113 496 0123')

# background: sky, grass, path
BG="color=c=0x87CEEB:s=1280x720:r=$FPS:d=$D,drawbox=x=0:y=500:w=1280:h=220:color=0x3C8D2F@1:t=fill,drawbox=x=0:y=560:w=1280:h=60:color=0xC2B280@1:t=fill"

# gate sprite on a key colour: two posts + three bars (brown)
ffmpeg -y -v error -f lavfi -i "color=c=0xFF00FF:s=300x340,format=rgb24,\
drawbox=x=10:y=40:w=30:h=300:color=0x6B4423:t=fill,\
drawbox=x=260:y=40:w=30:h=300:color=0x6B4423:t=fill,\
drawbox=x=10:y=40:w=280:h=24:color=0x6B4423:t=fill,\
drawbox=x=10:y=170:w=280:h=24:color=0x6B4423:t=fill,\
drawbox=x=10:y=290:w=280:h=24:color=0x6B4423:t=fill" -frames:v 1 gate.png

INPUTS=(-f lavfi -i "$BG")
idx=1; LAST="[0:v]"; FC=""
for g in $GATES; do
  INPUTS+=(-loop 1 -framerate "$FPS" -t $D -i gate.png)
  FC+="[${idx}:v]colorkey=0xFF00FF:0.1:0.0[k${idx}];${LAST}[k${idx}]overlay=x='1280-(t-$g)*(1580/4)':y=230:enable='between(t,$g,$g+4)':eval=frame[v${idx}];"
  LAST="[v${idx}]"; idx=$((idx+1))
done
FC+="${LAST}${S1},${S2},${S3}[vout]"

# --- narration (espeak-ng), mixed at known times
say() { espeak-ng -v en-gb -s 150 -w "say_$1.wav" "$2"; }
say 1 "Okay, I am turning left, past the school."
say 2 "Remember to buy oat milk, and call Priya at five o'clock."
say 3 "That is a lovely old oak tree over there."
say 4 "I think the dentist is just ahead on the right."
declare -A AT=( [1]=3 [2]=52 [3]=26 [4]=66 )
AIN=(); AF=""; n=0
for k in 1 2 3 4; do AIN+=(-i "say_$k.wav"); AF+="[$((n+idx))]adelay=$((AT[$k]*1000))|$((AT[$k]*1000))[a$n];"; n=$((n+1)); done
AF+="$(for j in 0 1 2 3; do printf '[a%s]' $j; done)amix=inputs=4:normalize=0,apad=whole_dur=$D[aout]"

ffmpeg -y -v error "${INPUTS[@]}" "${AIN[@]}" -filter_complex "${FC};${AF}" \
  -map "[vout]" -map "[aout]" -t $D -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -c:a aac -b:a 96k -movflags +faststart "$OUT/SK-WALK-01.mp4"

# captions with the same times as the speech (ground truth for the link and file tests)
python3 "$HERE/build.py" srt SK-WALK-01 "$OUT/SK-WALK-01.en.srt"
cd "$OUT" && rm -rf .work-walk
