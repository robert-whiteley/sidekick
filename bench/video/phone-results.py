#!/usr/bin/env python3
"""Turns an `adb logcat -d -v epoch` dump into the measurement table of the phone test plan
(plan section 10.7): the log lines the live-video work prints, counted and timed, against the
latency targets of section 5.5.

    adb logcat -d -v epoch > run.log
    python3 bench/video/phone-results.py run.log [--since EPOCH] [--test L1] [--csv] [--emulator]

  --since EPOCH   only lines at or after this phone time (seconds since 1970; `adb shell date +%s`)
  --test ID       a phone test id: prints that test's targets next to what was measured
  --csv           one row per measurement (test id, metric, value, target, pass) for the sheet
  --emulator      the emulator's limits (EMULATOR_TARGETS) instead of the phone's: the same lines read
                  on x86 CPU emulation next to a model that holds the CPU, which the Pixel 5 targets
                  were never meant for. The android-emu.yml video flows pass it (also SIDEKICK_EMU=1).

Lines it reads (names fixed by the plan, section 8; [replay] is the replay camera's own):
  [frame] embedded in N ms (fast)        [frame] ocr N ms boxes=B
  [sampler] kept=K dropped=D reason=...  [wake] mark at T, frames=N
  [look] plan live|recall frames=N verify=V
  [look] first word N ms, done N ms      [recall] N hits gate=G sightings=S in N ms
  [retention] video N MB deleted, kept H hours
  [video] captions via=X N lines in N ms / frames N at t=... in N ms / done source=ID in N ms
  [replay] started file=... startedAt=EPOCH_MS / frame at=EPOCH_MS video=SECONDS
"""
import csv, os, re, statistics, sys

TARGETS = {  # metric: (limit, unit), plan 5.5
    'frame embed p50': (300, 'ms'), 'frame embed p95': (800, 'ms'),
    'ocr p95': (2900, 'ms'),
    'look first word p50': (8000, 'ms'), 'look done p50': (22000, 'ms'),
    'recall retrieval p50': (1000, 'ms'), 'recall retrieval p95': (2000, 'ms'),
    'replay frame lag max': (1000, 'ms'),
    'index lag p95': (5000, 'ms'),
}
# The same checks on the Android emulator (CPU only, 4 cores shared with the model, the camera replayed
# from a file). Measured there on 13-14 Dec 2026 (android-emu.yml video_live): frame embed p50 739 to
# 1,329 ms and p95 2.5 to 3.2 s (about 4 times the Pixel 5's targets), the index sustaining 0.2 to 0.4
# frames a second so its lag grows while a question holds the CPU (p95 8 s to 160 s). So the speed
# limits are set to about 10 times the phone's, which still fails a hung or 10 times slower
# pipeline, and the lag limit to the time in which a seen thing must be searchable at all. The replay
# clock does not depend on the CPU, so its limit is the phone's. docs/BENCH.md "Emulator limits".
EMULATOR_TARGETS = {
    'frame embed p50': (3000, 'ms'), 'frame embed p95': (8000, 'ms'),
    'ocr p95': (29000, 'ms'),
    'look first word p50': (80000, 'ms'), 'look done p50': (220000, 'ms'),
    'recall retrieval p50': (10000, 'ms'), 'recall retrieval p95': (20000, 'ms'),
    'replay frame lag max': (1000, 'ms'),
    'index lag p95': (300000, 'ms'),
}
TEST_TARGETS = {  # test id: (first word ms, done ms) from bench/video/questions.ts PHONE_TESTS
    'L1': (8000, 22000), 'L2': (8000, 22000), 'L3': (8000, 22000), 'L4': (8000, 22000), 'L5': (8000, 22000),
    'L6': (8000, 22000), 'L7': (None, 28000), 'L8': (None, 75000), 'R1': (None, 25000), 'R3': (None, 25000),
    'R4': (None, 30000), 'R5': (None, 30000), 'R8': (None, 15000), 'D1': (None, 12000), 'D4': (None, 25000),
    'D5': (None, 20000), 'K1': (None, 12000), 'C1': (None, 30000), 'W1': (None, 25000),
}

LINE = re.compile(r'^\s*(?:(?P<t>\d{9,10}\.\d+)\s+)?.*?(?P<msg>\[(?:frame|sampler|wake|look|recall|retention|video|replay|index)\].*)$')


def pct(v, p):
    v = sorted(v)
    return v[min(len(v) - 1, int(round(p / 100 * (len(v) - 1))))] if v else None


def parse(path, since=None):
    ev = []
    for raw in open(path, errors='replace'):
        m = LINE.match(raw.rstrip('\n'))
        if not m:
            continue
        t = float(m['t']) if m['t'] else None
        if since is not None and t is not None and t < since:
            continue
        ev.append((t, m['msg']))
    return ev


def nums(ev, rx, group=1):
    out = []
    for _, msg in ev:
        m = re.search(rx, msg)
        if m:
            out.append(float(m[group]))
    return out


def measure(ev):
    r = {}
    emb = nums(ev, r'\[frame\] embedded in (\d+) ms \(fast\)')
    ocr = nums(ev, r'\[frame\] ocr (\d+) ms')
    first = nums(ev, r'\[look\] first word (\d+) ms')
    done = nums(ev, r'\[look\] first word \d+ ms, done (\d+) ms')
    rec = nums(ev, r'\[recall\] \d+ hits .* in (\d+) ms')
    r['frames embedded'] = len(emb)
    if emb:
        r['frame embed p50'], r['frame embed p95'] = pct(emb, 50), pct(emb, 95)
    if ocr:
        r['ocr n'], r['ocr p95'] = len(ocr), pct(ocr, 95)
    if first:
        r['look first word p50'] = pct(first, 50)
    if done:
        r['look done p50'], r['look done p95'] = pct(done, 50), pct(done, 95)
    if rec:
        r['recall retrieval p50'], r['recall retrieval p95'] = pct(rec, 50), pct(rec, 95)
    idx = [
        m
        for _, msg in ev
        for m in [
            re.search(
                r'\[index\] sustainable=([\d.]+) fps avgMs=(\d+) .* window=(\d+) ms waiting=(\d+) lag p50=(\d+) p95=(\d+) ms dropped=(\d+)',
                msg,
            )
        ]
        if m
    ]
    if idx:
        last = idx[-1]
        r['index sustainable fps'], r['index avg embed ms'], r['index window ms'] = float(last[1]), int(last[2]), int(last[3])
        r['index lag p50'], r['index lag p95'], r['index dropped'] = int(last[5]), int(last[6]), int(last[7])
    wake = [int(m[1]) for _, msg in ev for m in [re.search(r'\[wake\] mark at \S+, frames=(\d+)', msg)] if m]
    if wake:
        r['wake marks'], r['wake frames min'] = len(wake), min(wake)
    kept = [(int(m[1]), int(m[2])) for _, msg in ev for m in [re.search(r'\[sampler\] kept=(\d+) dropped=(\d+)', msg)] if m]
    if kept:
        r['sampler kept (last)'], r['sampler dropped (last)'] = kept[-1]
    plans = [m[1] for _, msg in ev for m in [re.search(r'\[look\] plan (live|recall)', msg)] if m]
    for p in ('live', 'recall'):
        if plans:
            r[f'look plans {p}'] = plans.count(p)
    ret = [(float(m[1]), int(m[2])) for _, msg in ev for m in [re.search(r'\[retention\] video (\d+) MB deleted, kept (\d+) hours', msg)] if m]
    if ret:
        r['retention MB deleted'], r['retention kept hours (last)'] = sum(a for a, _ in ret), ret[-1][1]
    vid = [msg for _, msg in ev if msg.startswith('[video]')]
    if vid:
        r['video lines'] = len(vid)
    # replay: do the frames' times follow the clock the video started on? (plan: within 1 s)
    # Each replay has its own start line (video length, speed) and its frames come before the next
    # start: a log with several replays (the rig checks run four, at 1x, 2x and once without a loop)
    # is measured run by run, never with the first run's speed.
    runs, cur = [], None
    for _, msg in ev:
        st = re.search(r'\[replay\] started .*startedAt=(-?\d+) durationMs=(\d+) speed=([\d.]+) loop=(\w+)', msg)
        fr = re.search(r'\[replay\] frame at=(\d+) video=([\d.]+)', msg)
        if st:
            cur = (int(st[1]), int(st[2]) / 1000.0, float(st[3]), st[4] == 'true', [])
            runs.append(cur)
        elif fr and cur:
            # Only the replay's own frames: the one it replaced hands a few more on, with its old
            # clock (scripts/video-fixtures/emu-score.py own_frames).
            at, v = int(fr[1]), float(fr[2])
            want = (at - cur[0]) / 1000.0 * cur[2]
            want = want % cur[1] if cur[3] else want
            d = abs(v - want)
            if min(d, cur[1] - d if cur[3] else d) <= 0.2:
                cur[4].append((at, v))
    frames = [f for run in runs for f in run[4]]
    if frames:
        r['replay frames'] = len(frames)
    gaps, errs = [], []
    for _, dur, speed, _, fs in runs:
        for (a1, v1), (a2, v2) in zip(fs, fs[1:]):
            dv = (v2 - v1) % dur  # a loop wraps the video second back to 0
            errs.append(abs(dv - (a2 - a1) / 1000.0 * speed) * 1000)
            gaps.append(a2 - a1)
    if errs:
        r['replay frame gap p50 ms'] = pct(gaps, 50)
        r['replay frame lag max'] = max(errs)
    return r


def main(argv):
    if len(argv) < 2 or argv[1] in ('-h', '--help'):
        sys.exit(__doc__)
    since = float(argv[argv.index('--since') + 1]) if '--since' in argv else None
    test = argv[argv.index('--test') + 1] if '--test' in argv else None
    ev = parse(argv[1], since)
    r = measure(ev)
    emu = '--emulator' in argv or os.environ.get('SIDEKICK_EMU') == '1'
    targets = EMULATOR_TARGETS if emu else TARGETS
    rows = []
    for k, v in r.items():
        if v is None:
            continue
        lim = targets.get(k)
        ok = '' if lim is None else ('pass' if v <= lim[0] else 'FAIL')
        rows.append((test or '', k, v, '' if lim is None else f'<= {lim[0]} {lim[1]}', ok))
    if test in TEST_TARGETS:
        fw, dn = TEST_TARGETS[test]
        if emu:  # the same 10 times as the limits above
            fw, dn = (fw and fw * 10), (dn and dn * 10)
        for k, lim in (('look first word p50', fw), ('look done p50', dn)):
            if lim is not None and k in r:
                rows = [x for x in rows if x[1] != k]
                rows.append((test, k, r[k], f'<= {lim} ms', 'pass' if r[k] <= lim else 'FAIL'))
    if '--csv' in argv:
        w = csv.writer(sys.stdout, lineterminator='\n')
        w.writerow(['test', 'metric', 'value', 'target', 'result'])
        w.writerows(rows)
    else:
        print(f'{len(ev)} lines read' + (' (emulator limits)' if emu else ''))
        for _, k, v, t, ok in rows:
            print(f'  {k:32} {v:>10g}  {t:14} {ok}')
        if not rows:
            print('  none of the live-video log lines are in this log')


if __name__ == '__main__':
    main(sys.argv)
