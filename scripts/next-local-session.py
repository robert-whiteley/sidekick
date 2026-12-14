#!/usr/bin/env python3
"""Writes docs/NEXT-LOCAL-SESSION.md: the rows of docs/retest/*.md that only the real Pixel (or an
iPhone, a car, a second phone) can answer, in the order that spends the least of the owner's time.

    python3 scripts/next-local-session.py            print it
    python3 scripts/next-local-session.py --write    write docs/NEXT-LOCAL-SESSION.md
    python3 scripts/next-local-session.py --check    exit 1 when the written file is out of date

Every row of the retest files carries one tag, which the owner or an agent sets when the row is written:
  **[CLOUD: flow]**    an emulator flow or a workflow checks it now (the flow is named)
  **[EMU]**            an emulator could check it; no flow yet (not on the phone list; cheapest to automate next)
  **[DEVICE: why]**    needs the real phone: real lenses or a USB camera, heat, battery or CPU, Bluetooth,
                       sound in a room, a Play-installed permission flow, notification access, real accounts
A row with no tag is listed as UNTAGGED at the end, so a new retest file cannot slip in unsorted.
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RETEST = os.path.join(ROOT, 'docs', 'retest')
OUT = os.path.join(ROOT, 'docs', 'NEXT-LOCAL-SESSION.md')
TAG = re.compile(r'\*\*\[(CLOUD|EMU|DEVICE)(?:: ([^\]]*))?\]\*\*')

# key, title, hands-on minutes per row, regex on the reason. Listed in the order to do them: the one-off
# set-up, then what needs nothing but the phone, then what needs a helper or a stand, then what leaves the
# phone busy (long runs last). A row goes to the first session in CLASSIFY whose regex matches its reason.
SESSIONS = [
    ('setup', 'Set up the phone once', 15, r'install the debug build'),
    ('settings', 'Phone settings and hardware: Bluetooth, Wi-Fi, NFC, battery, panels, shortcuts, permission prompts', 1.5, r'.'),
    ('voice', 'Voice: Listen, the wake word, spoken answers (a second person or the laptop speaker, a quiet room)', 2.5, r'Listen|wake|speech|voice|microphone|spoken|sound|barge|bystander|quiet|mic\b|Do Not Disturb and spoken|CPU'),
    ('camera', 'Real camera: lenses, a USB camera, the laptop screen in front of the phone, a walk', 5, r'lens|lenses|camera|USB|walking|motion blur'),
    ('reader', 'Screen readers (TalkBack on the Pixel)', 3, r'TalkBack'),
    ('accounts', 'Accounts and links: a hosted video link (an unlisted YouTube video, a Pages site), Google Drive', 4, r'hosted|account|Drive'),
    ('others', 'Other phones and places: an iPhone, a second phone, a car', 3, r'iPhone|second phone|another phone|a car|Quick Share|AirDrop|Bluetooth in a car'),
    ('long', 'Long runs: start them last and leave them (hands on: the start and the reading of the log, 8 minutes a run)', 8, r'minutes|hours?\b|battery, heat|soak|60 min'),
]
CLASSIFY = ['others', 'setup', 'accounts', 'long', 'reader', 'camera', 'voice', 'settings']
# Waiting time that needs no hands, by row id or file.
UNATTENDED = {'B1': 120, 'B2': 120, 'S4': 30, 'fix-listen2-bg-budget': 60, 'S2': 10, 'B3': 10, 'B6': 60}


def rows():
    for f in sorted(os.listdir(RETEST)):
        if not f.endswith('.md'):
            continue
        name = f[:-3]
        in_table = False
        test_table = False
        for line in open(os.path.join(RETEST, f), encoding='utf8'):
            line = line.rstrip('\n')
            if line.startswith('|'):
                cells = [c.strip() for c in line.strip().strip('|').split('|')]
                if not in_table:
                    in_table = True
                    # Only tables of checks (they have a Pass or Result column); the videos and the methods are reference.
                    test_table = any(re.match(r'(Pass|Result to note|Where)$', c) for c in cells)
                    continue
                if not test_table:
                    continue
                if set(''.join(cells)) <= set('-: '):
                    continue
                m = TAG.search(cells[-1])
                if not m and len(cells) > 2 and cells[-1] == '(method)':
                    continue
                ident = re.search(r'\*\*([A-Z]+\d+)\*\*', line)
                body = next((c for c in cells[:-1] if c and not re.fullmatch(r'\d+|\*\*[A-Z]+\d+\*\*', c)), cells[0])
                yield name, ident.group(1) if ident else '', m, body
            else:
                in_table = False
                m = re.match(r'(\d+)\. (.*)', line)
                if m and TAG.search(m.group(2)):
                    t = TAG.search(m.group(2))
                    yield name, f'step {m.group(1)}', t, TAG.sub('', m.group(2)).strip()
                elif m and name != 'chore-prune-branches':
                    yield name, f'step {m.group(1)}', None, m.group(2)
                elif TAG.match(line.strip()):
                    t = TAG.match(line.strip())
                    yield name, 'section', t, 'the section above'
                elif line.startswith('**[') and TAG.match(line):
                    pass


def clean(s, n=110):
    s = re.sub(r'`|\*\*', '', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s if len(s) <= n else s[: n - 1].rstrip() + '…'


# What the blind runner (bench/llm/blind.ts, `emulated`) can stand in for: no setup, or only "offline".
BLIND_EMULATED = re.compile(r'^(the )?(phone |device |app )?\s*(is )?(offline|has no (internet|signal|network|connection)|no (internet|signal|network|connection))\.?$', re.I)


def blind_section():
    """The newest real blind round's cases that the CI runner cannot do (a setup it cannot make: the mic, the
    camera, speed on the phone, hardware buttons) and the round for the competitor apps, by id only: the
    case text stays in blind/cases (docs/BLIND-TESTING.md), which only a blind-role session may read."""
    d = os.path.join(ROOT, 'blind', 'cases')
    rounds = sorted(f[:-5] for f in os.listdir(d) if f.endswith('.json') and f != 'sample.json' and not f.endswith('-regression.json')) if os.path.isdir(d) else []
    if not rounds:
        return []
    cases = json.load(open(os.path.join(d, rounds[-1] + '.json'), encoding='utf8'))
    dev = [c['id'] for c in cases if (c.get('setup') or '').strip() and not BLIND_EMULATED.match(c['setup'].strip()) and c['setup'].strip().lower() not in ('none', 'n/a', '-')]
    out = [f'## Blind round {rounds[-1]}: {len(cases)} cases\n',
           'Generated from `blind/cases/` (ids only). Do these in a **blind-role** session (`touch .blind-role` in the checkout: it keeps the app\'s code',
           'and prompts unreadable, and reads the case text from `blind/cases/{round}.json`), never in the session that fixes things.\n'.replace('{round}', rounds[-1]),
           f'- **Phone only** ({len(dev)}): the CI run records "skipped: needs device" for these; run each on the phone (mic, camera, speed, hardware buttons)'
           + (': ' + ', '.join(f'`{i}`' for i in dev) if dev else '.'),
           f'- **Competitor apps** ({len(cases)}): every case of the round, on each competitor app, by hand or by adb: `blind/runs/phone-{rounds[-1]}-<app>.json`, in the format',
           '  of `scripts/blind-transcript.py` (per case: `turns` with `user` and `reply`, `model_secs`). The judge grades all apps anonymised as A, B and C',
           '  (`scripts/blind-judge-pack.py`). Keep the files on the branch `blind-runs`.', '']
    return out


def build():
    counts = {'CLOUD': 0, 'EMU': 0, 'DEVICE': 0, 'UNTAGGED': 0}
    device, untagged = [], []
    for name, ident, m, body in rows():
        if not m:
            counts['UNTAGGED'] += 1
            untagged.append((name, ident, clean(body)))
            continue
        if ident == 'section':
            continue
        counts[m.group(1)] += 1
        if m.group(1) == 'DEVICE':
            device.append((name, ident, m.group(2) or '', clean(body)))
    by_key = {k: (k, t, m, rx) for k, t, m, rx in SESSIONS}
    bucket = {k: [] for k, _, _, _ in SESSIONS}
    for name, ident, why, body in device:
        for k in CLASSIFY:
            if re.search(by_key[k][3], why, re.I):
                bucket[k].append((name, ident, why, body, by_key[k][2]))
                break
    # Minutes: the set-up once; a long run once per file (its rows are one run); the rest per row.
    mins = {}
    for k, _, m, _ in SESSIONS:
        v = bucket[k]
        mins[k] = (m if v else 0) if k == 'setup' else m * len({x[0] for x in v}) if k == 'long' else m * len(v)
    hands = sum(mins.values())
    unattended = sum(v for k, v in UNATTENDED.items() if any(k in (n, i) for n, i, _, _, _ in device_flat(bucket)))
    out = []
    w = out.append
    w('# The next local session: only what needs the real phone\n')
    w('Generated by `python3 scripts/next-local-session.py --write` from the tags in `docs/retest/*.md`; do not edit by hand.')
    w('Every other row of those files is tagged CLOUD (an emulator flow or workflow checks it on main and on the train, and the')
    w('flow is named in the row) or EMU (an emulator could check it, no flow yet: not on this list).\n')
    w(f"Rows: {counts['CLOUD']} CLOUD, {counts['EMU']} EMU, {counts['DEVICE']} DEVICE" + (f", {counts['UNTAGGED']} untagged" if counts['UNTAGGED'] else '') + '.\n')
    w(f'**Laptop and phone time, hands on: about {round(hands / 60, 1)} hours** ({int(round(hands))} minutes at the rates below), plus about '
      f'{round(unattended / 60, 1)} hours of runs that need nobody once started (start them first or last, read the log after).\n')
    w('Before you start: in GitHub Actions take the artifacts of the last green `Android emulator checks` run on main: `sk-videos` (the test')
    w('videos, so nothing is generated on the laptop) and, from `Replay APK`, `sidekick-replay-apk` (the arm64 debug build).\n')
    w('| # | Session | Rows | Minutes, hands on |')
    w('| --- | --- | --- | --- |')
    n = 0
    for k, title, m, _ in SESSIONS:
        if bucket[k]:
            n += 1
            w(f'| {n} | {title.split(":")[0].split(" (")[0]} | {len(bucket[k])} | {round(mins[k])} |')
    w('')
    n = 0
    for k, title, m, _ in SESSIONS:
        v = bucket[k]
        if not v:
            continue
        n += 1
        w(f'## {n}. {title}\n')
        for name, ident, why, body, _ in v:
            w(f'- `{name}` {ident}: {body}' + (f' (_{why}_)' if why else ''))
        w('')
    if untagged:
        w('## Untagged rows (tag them CLOUD, EMU or DEVICE in their file)\n')
        for name, ident, body in untagged:
            w(f'- `{name}` {ident}: {body}')
        w('')
    w('Rates: ' + ', '.join(f'{m:g} min a row ({t.split(":")[0].split(" (")[0].lower()})' for k, t, m, _ in SESSIONS if k not in ('setup', 'long')) + '; the one-off set-up 15 minutes; 8 minutes for each long run.')
    out.extend(blind_section())
    return '\n'.join(out) + '\n'


def device_flat(bucket):
    for v in bucket.values():
        for x in v:
            yield x


if __name__ == '__main__':
    text = build()
    if '--write' in sys.argv:
        open(OUT, 'w', encoding='utf8').write(text)
        print('wrote', OUT)
    elif '--check' in sys.argv:
        cur = open(OUT, encoding='utf8').read() if os.path.exists(OUT) else ''
        sys.exit(0 if cur == text else 1)
    else:
        sys.stdout.write(text)
        # Informational only (never in the written file, never an exit code): open blind findings.
        try:
            r = subprocess.run(['node', os.path.join(ROOT, 'scripts', 'blind-findings.mjs'), '--brief'],
                               capture_output=True, text=True, timeout=20)
            if r.stdout.strip():
                sys.stdout.write('\n' + r.stdout)
        except Exception:
            pass
