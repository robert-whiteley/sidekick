#!/usr/bin/env python3
"""Idle CPU of the app from two snapshots of its /proc (scripts/android-emu.sh flow idle_cpu).

  idle-cpu.py report <before> <after> <seconds> [<max main s/min>]
      <before>, <after>: the output of `head -n1 /proc/<pid>/stat /proc/<pid>/task/*/stat`
      taken <seconds> apart on the device. Prints the main thread's and the whole process's CPU
      in seconds per minute and the busiest threads; exits 1 when the main thread used more than
      <max main s/min> (the regression threshold), 2 when the snapshots can't be read.
  idle-cpu.py selftest

The main thread is the task whose id is the process id; its CPU is what a frame callback that
re-posts itself every vsync costs (docs/phone-results-2026-12-04b.md: 4.86 s/min on the Pixel 5).
Times are utime + stime in clock ticks (USER_HZ, 100 on Android).
"""
import re
import sys

HZ = 100
STAT = re.compile(r'^(\d+) \((.*)\) \S+ ((?:\S+ ){10})(\d+) (\d+) ')


def parse(text):
    """{'proc': (pid, ticks), 'tasks': {tid: (name, ticks)}} from `head` output of stat files."""
    proc = None
    tasks = {}
    where = ''
    for line in text.splitlines():
        line = line.strip()
        if line.startswith('==>'):
            where = line
            continue
        m = STAT.match(line)
        if not m:
            continue
        tid, name, ticks = int(m.group(1)), m.group(2), int(m.group(4)) + int(m.group(5))
        if '/task/' in where:
            tasks[tid] = (name, ticks)
        else:
            proc = (tid, ticks)
    if proc is None or proc[0] not in tasks:
        return None
    return {'proc': proc, 'tasks': tasks}


def report(before, after, seconds):
    a, b = parse(before), parse(after)
    if not a or not b or a['proc'][0] != b['proc'][0] or seconds <= 0:
        return None
    pid = a['proc'][0]
    per_min = 60.0 / seconds / HZ
    main = (b['tasks'][pid][1] - a['tasks'][pid][1]) * per_min
    proc = (b['proc'][1] - a['proc'][1]) * per_min
    busy = []
    for tid, (name, ticks) in b['tasks'].items():
        d = ticks - a['tasks'].get(tid, (name, 0))[1]
        if d > 0:
            busy.append((d * per_min, tid, name))
    busy.sort(reverse=True)
    return {'main': main, 'proc': proc, 'top': busy[:6]}


def fmt(r):
    top = ', '.join(f'{n}({t}) {s:.2f}' for s, t, n in r['top']) or 'none'
    return (f"idle cpu: main thread {r['main']:.2f} s/min, process {r['proc']:.2f} s/min; "
            f'busiest threads (s/min): {top}')


def selftest():
    def snap(p, m, t):
        return (f'==> /proc/42/stat <==\n42 (dev.app) S 1 2 3 4 5 6 7 8 9 10 {p} 0 0 0\n\n'
                f'==> /proc/42/task/42/stat <==\n42 (dev.app) S 1 2 3 4 5 6 7 8 9 10 {m} 0 0 0\n\n'
                f'==> /proc/42/task/43/stat <==\n43 (mqt_js) S 1 2 3 4 5 6 7 8 9 10 {t} 0 0 0\n')
    r = report(snap(100, 50, 40), snap(600, 450, 80), 60)
    assert r is not None
    assert abs(r['main'] - 4.0) < 1e-9, r
    assert abs(r['proc'] - 5.0) < 1e-9, r
    assert r['top'][0][2] == 'dev.app' and r['top'][1][2] == 'mqt_js', r
    # A thread name with spaces and brackets, and a thread born during the window.
    b = snap(0, 0, 0)
    c = snap(10, 5, 0) + '==> /proc/42/task/44/stat <==\n44 (a (b) c) S 1 2 3 4 5 6 7 8 9 10 3 2 0 0\n'
    r = report(b, c, 30)
    assert r and {n for _, _, n in r['top']} == {'dev.app', 'a (b) c'}, r
    assert report('', c, 30) is None
    assert report(b, c.replace('/proc/42/', '/proc/43/', 1).replace('42 (dev', '43 (dev', 1), 30) is None
    print('selftest ok')


def main(argv):
    if len(argv) >= 2 and argv[1] == 'selftest':
        selftest()
        return 0
    if len(argv) < 5 or argv[1] != 'report':
        print(__doc__.strip(), file=sys.stderr)
        return 2
    with open(argv[2], encoding='utf8', errors='replace') as f:
        before = f.read()
    with open(argv[3], encoding='utf8', errors='replace') as f:
        after = f.read()
    r = report(before, after, float(argv[4]))
    if r is None:
        print('idle cpu: could not read the snapshots', file=sys.stderr)
        return 2
    print(fmt(r))
    if len(argv) > 5 and r['main'] > float(argv[5]):
        print(f'idle cpu: main thread over {float(argv[5]):.2f} s/min')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
