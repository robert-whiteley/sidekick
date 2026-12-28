#!/usr/bin/env python3
"""What the flow data_roundtrip (scripts/android-emu.sh) holds against what was made
(src/engine/roundtrip-bench.ts).

  roundtrip.py zip <export.zip>              every made-up row and file is in the export
  roundtrip.py same <before> <after> all     the same fingerprints, a line a table
  roundtrip.py same <before> <after> backup  the same, but for what a backup leaves out on purpose
"""
import json
import sys
import zipfile

FIRST, PICTURES = 900_001, 5_500
# Kept on the phone and not in a backup (the Backup page says so).
THIS_PHONE = {'named_places', 'location_track'}


def zip_problems(path):
    z = zipfile.ZipFile(path)
    out = []
    if z.testzip():
        out.append('a file in the zip is damaged')
    names = z.namelist()
    if len(set(names)) != len(names):
        out.append('a name is in the zip twice')
    j = json.loads(z.read('memory.json'))
    mine = [m for m in j['moments'] if FIRST <= m['id'] < FIRST + PICTURES]
    frames = [f for f in j['frames'] if FIRST <= f['moment_id'] < FIRST + PICTURES]
    if len(mine) != PICTURES or len(frames) != PICTURES:
        out.append(f'{len(mine)} memories and {len(frames)} frames of {PICTURES}')
    paths = [r[c] for r, c in [(m, 'photo_path') for m in mine] + [(m, 'audio_path') for m in mine]
             + [(f, 'thumb_path') for f in frames] if r.get(c)]
    if len(paths) != PICTURES + 6:
        out.append(f'{len(paths)} files named of {PICTURES + 6}')
    have = set(names)
    for p in paths + ['stills/rt/1.jpg', 'video/rt/1.mp4', 'edits/rt-1.jpg', 'sheets/rt-1.xlsx']:
        if p not in have:
            out.append(f'{p} is not in the zip')
        elif z.read(p).decode() != 'RT ' + p.split('/')[-1]:
            out.append(f'{p} is another file')
    for key, mark in [('people', 'Wren Testperson'), ('scenes', 'Quay'), ('videos', 'Bread'), ('facts', 'RT likes plums'),
                      ('followups', 'RT oil the gate'), ('activity', 'RT'), ('waitingToSend', 'RT the boat is mended'),
                      ('namedPlaces', 'RT Boathouse')]:
        if mark not in json.dumps(j.get(key)):
            out.append(f'{key} lacks what was made')
    for key in ('momentPeople', 'photoDescriptions', 'videoSegments', 'locationTrack'):
        if not j.get(key):
            out.append(f'{key} is empty')
    if j.get('settings', {}).get('wakePhrase') != 'hello boat':
        out.append('the setting is not in it')
    if '0.25,0.75' in json.dumps(j):
        out.append('a voiceprint is in it')
    print(f'  export: {len(names)} files, {len(mine)} memories, {len(paths)} named files looked at')
    return out


def prints(path):
    rows = [json.loads(x) for x in open(path, encoding='utf-8') if x.strip()]
    return {r['table']: {k: v for k, v in r.items() if k not in ('step', 'table')} for r in rows if r['step'] == 'print'}


def differences(before, after, backup):
    out = []
    for table, a in before.items():
        b = after.get(table, {})
        if backup and table in THIS_PHONE:
            if b.get('rows'):
                out.append(f'{table} came back though a backup leaves it out')
            continue
        out += [f'{table}.{c}: not the same' for c in a if b.get(c) != a[c]]
        if not a:
            out.append(f'{table}: nothing to compare')
    return out or ([] if len(before) > 10 else ['too few tables to compare'])


def main(args):
    if args[0] == 'zip':
        bad = zip_problems(args[1])
    else:
        bad = differences(prints(args[1]), prints(args[2]), args[3] == 'backup')
        print(f'  compared: {len(prints(args[1]))} tables')
    for b in bad[:20]:
        print(f'  {b}')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
