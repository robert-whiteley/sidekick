#!/usr/bin/env python3
"""Memory during an emulator job (scripts/android-emu.sh run), so a dead emulator or a closed app can be told
from an app that grew too large. In MB:

  emu-mem.py log <serial> <package> <file>   a reading every 10 s, until it is stopped
  emu-mem.py report <file> <app log>         the app at its largest and what it did then; the least memory left;
                                             and, when the emulator stopped answering, the last readings before it

The app's size is what it holds itself (own), files it maps (the models; the phone can drop and read those again),
and what was swapped out. web is the browser view's own programs, beside the app. The emulator has 8 GB: a phone with 6 GB closes a large app sooner than it does.
"""
import re
import subprocess
import sys
import time

READ = ('date "+%m-%d %H:%M:%S"; grep -E "^(MemAvailable|SwapFree):" /proc/meminfo; p=$(pidof {pkg} | cut -d" " -f1); '
        '[ -z "$p" ] || {{ echo "pid $p"; grep -E "^(VmRSS|RssAnon|RssFile|RssShmem|VmSwap):" /proc/$p/status; }}; ps -A -o RSS,NAME | grep -E "sandboxed_process|webview_zygote" | while read r n; do echo "web $r"; done')
DOING = re.compile(r'\[(llm|decide|ask|lookup|research|memory|task|start|setup|download|picture|embed\w*)\]|FATAL')


def mb(text, name):
    m = re.search(rf'^{name}:\s+(\d+)', text, re.M)
    return int(m[1]) // 1024 if m else None


def runner():
    """Free on the machine, and the size of the emulator's own program there."""
    try:
        free = mb(open('/proc/meminfo').read(), 'MemAvailable')
        ps = subprocess.run(['ps', '-eo', 'rss=,comm='], capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.SubprocessError):
        return None, 0
    return free, sum(int(x.split()[0]) for x in ps.splitlines() if 'qemu-system' in x) // 1024


def line(host, text):
    """One reading as a line of name=value, from what the emulator said ('' when it did not answer)."""
    free, emulator = host
    out = [f'runner={free}', f'emulator={emulator}']
    when = re.match(r'\d\d-\d\d \d\d:\d\d:\d\d', text)
    if not when:
        return ' '.join(['--', *out, 'gone=1'])
    out += [f"left={mb(text, 'MemAvailable')}", f"swapleft={mb(text, 'SwapFree')}"]
    out.append(f"web={sum(map(int, re.findall(r'^web (\d+)', text, re.M))) // 1024}")
    pid = re.search(r'^pid (\d+)', text, re.M)
    if pid and mb(text, 'VmRSS') is not None:
        own, files, swapped = (mb(text, n) or 0 for n in ('RssAnon', 'RssFile', 'VmSwap'))
        out += [f"app={mb(text, 'VmRSS') + swapped}", f'own={own}', f'files={files}', f'swapped={swapped}', f'pid={pid[1]}']
    elif pid:
        out += [f'pid={pid[1]}', 'unread=1']
    return f"{when[0].replace(' ', 'T')} " + ' '.join(out)


def log(serial, pkg, path):
    while True:
        try:
            text = subprocess.run(['adb', '-s', serial, 'shell', READ.format(pkg=pkg)], stdin=subprocess.DEVNULL,
                                  capture_output=True, text=True, timeout=20).stdout.replace('\r', '')
        except (OSError, subprocess.SubprocessError):
            text = ''
        with open(path, 'a') as f:
            f.write(line(runner(), text) + '\n')
        time.sleep(10)


def readings(path):
    out = []
    for x in open(path, errors='ignore'):
        when, *rest = x.split()
        out.append(dict((k, None if v == 'None' else int(v)) for k, v in (y.split('=') for y in rest)) | {'when': when, 'text': x.strip()})
    return out


def near(app_log, when, before=40, after=5):
    """The app's own log lines around a reading (both on the emulator's clock)."""
    clock = lambda s: sum(int(a) * b for a, b in zip(re.findall(r'\d+', s)[:5], (31 * 86400, 86400, 3600, 60, 1)))
    out, at = [], clock(when)
    try:
        for x in open(app_log, errors='ignore'):
            if re.match(r'\d\d-\d\d \d\d:\d\d:\d\d', x) and at - before <= clock(x[:14]) <= at + after and DOING.search(x):
                out.append(x[6:14] + ' ' + re.sub(r'^.*?(?=\[|FATAL)', '', x[14:]).strip()[:150])
    except OSError:
        pass
    return out[-14:]


def report(path, app_log):
    try:
        got = readings(path)
    except OSError:
        got = []
    sized = [r for r in got if r.get('app')]
    if not sized:
        print(f'  memory: the app was never read ({len(got)} readings)')
    else:
        top = max(sized, key=lambda r: r['app'])
        own = max(sized, key=lambda r: r['own'] + r['swapped'])
        print(f"  memory: the app at its largest {top['app']} MB at {top['when'][6:]} (own {top['own']}, files {top['files']}, swapped {top['swapped']}); "
              f"its own at most {own['own'] + own['swapped']} MB at {own['when'][6:]}; {len(sized)} readings")
        for x in near(app_log, top['when']):
            print('    then: ' + x)
        if own is not top:
            for x in near(app_log, own['when']):
                print('    own at most: ' + x)
        print(f"  memory: least left in the emulator {min(r['left'] for r in sized if r['left'] is not None)} MB, "
              f"on the runner {min((r['runner'] for r in got if r['runner'] is not None), default='?')} MB")
        web = max(sized, key=lambda r: r.get('web') or 0)
        if web.get('web'):
            print(f"  memory: the browser view's own programs at most {web['web']} MB at {web['when'][6:]}, beside an app of {web['app']} MB")
        pids = list(dict.fromkeys(r['pid'] for r in sized))
        if len(pids) > 1:
            print(f'  memory: the app was started {len(pids)} times (closed by a flow, by Android, or by a crash)')
    if len(got) > 2 and all(r.get('gone') for r in got[-3:]):
        last = max((i for i, r in enumerate(got) if not r.get('gone')), default=-1)
        print('  memory: THE EMULATOR STOPPED ANSWERING. Its last readings:')
        for r in got[max(0, last - 11):last + 4]:
            print('    ' + r['text'])
        if last >= 0:
            for x in near(app_log, got[last]['when']):
                print('    last: ' + x)
        kills = subprocess.run('sudo -n dmesg -T 2>/dev/null | grep -iE "out of memory|oom|killed process|qemu|segfault" | tail -8', shell=True,
                               capture_output=True, text=True).stdout
        print('  the runner says: ' + (kills.strip()[:1500] or 'nothing about memory, a kill or the emulator'))


if __name__ == '__main__':
    if len(sys.argv) == 5 and sys.argv[1] == 'log':
        log(*sys.argv[2:])
    elif len(sys.argv) == 4 and sys.argv[1] == 'report':
        report(*sys.argv[2:])
    else:
        sys.exit(__doc__)
