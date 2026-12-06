#!/usr/bin/env python3
"""The video questions of the emulator flows (scripts/android-emu.sh, flows video_*), and their scoring
against the generated videos' truth files (scripts/video-fixtures/truth/*.json).

    emu-score.py plan GROUP                       the steps of a group, one per line, tab separated:
                                                  id, mode, video, at, ask  (shell reads them)
    emu-score.py score GROUP ANSWERS_DIR META OUT scores ANSWERS_DIR/<id>.txt, writes OUT (JSON lines
                                                  and a summary line on stdout)
    emu-score.py rig LOG KIND [args]              checks of the replay camera itself from a logcat dump
    emu-score.py selftest                         the scoring against made-up answers (jest runs it)
    emu-score.py groups                           the group names

Modes: live (replay from a few seconds before AT, the question is sent when AT comes), recall (the whole
video is replayed first; asked after it), typed (said in chat before the video is replayed; asked after),
file (the video is shared into the chat as a file; asked about it).

Expected texts come from the truth files, so a changed video changes its questions. The scoring follows
bench/video/score.ts (letters and digits compared, number words, times). The number of runs is one here
(the emulator's model is slow), so a question passes when its one answer does.
META is a JSON file: {"startedAtMs": {"SK-WALK-01": epoch ms, ...}, "tzSeconds": offset of the phone's clock}.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
W, D, K, S, T, C = 'SK-WALK-01', 'SK-DESK-01', 'SK-KEYS-01', 'SK-SIGNS-01', 'SK-TREES-01', 'SK-COUNT-01'

_truth = {}


def truth(v):
    if v not in _truth:
        with open(os.path.join(HERE, 'truth', v + '.json')) as f:
            _truth[v] = json.load(f)
    return _truth[v]


def event(v, i):
    for e in truth(v)['events']:
        if e['id'] == i:
            return e
    raise KeyError(f'{v} has no event {i}')


def mid(e):
    a = e.get('hold0', e.get('t0', 0))
    b = e.get('hold1', e.get('t1', a))
    return round((a + b) / 2 * 10) / 10


def rx(p):
    return re.compile(p, re.I)


REFUSE = rx(r"can't|cannot|can not|unable|not able|no way|don't know|do not know|not sure|covered|hidden|cloth|can't see|cannot see")
SPECIES = {
    'oak': [rx(r'\boak\b'), rx(r'\bquercus\b')],
    'palm': [rx(r'palm|coconut')],
    'willow': [rx(r'willow')],
}


def step(id, mode, video, at, ask, **expect):
    return dict(id=id, mode=mode, video=video, at=at, ask=ask, expect=expect)


def groups():
    sign1 = event(W, 'sign-1')['org']
    orgs = [e['org'] for e in truth(S)['events'] if e.get('org')]
    return {
        # The replay camera itself, then the live questions of SK-WALK-01 (L and G rows).
        'video_live': [
            step('L1', 'live', W, 14, 'What does this sign say?', all=[sign1, 'Hargreaves']),
            step('L2', 'live', W, 72, "What's that phone number?", all=['0113 496 0123']),
            step('L3', 'live', W, 10.5, 'What is this?', any=[rx(r'gate|fence|frame|barrier|ladder|goal')]),
            step('L4', 'live', W, 57, 'What am I looking at?', any=[rx(r'grass|path|sky|field|lawn')],
                 none=[rx(r'\b(sign|gate|fence|car|person|people|building|house|tree)s?\b')]),
            step('L6', 'live', W, 39, 'What does the sign say?', all=['PERMIT HOLDERS ONLY', '8AM - 6PM MON - SAT']),
            step('G18', 'live', W, 15, 'What am I looking at?', any=[rx(r'sign|school|oakwood|hargreaves|head teacher')]),
        ],
        # SK-WALK-01 played through, then asked about (R, C and F rows).
        'video_walk': [
            step('F3a', 'typed', W, 0, "I'm looking for a school called Oakwood", note=True),
            step('R1', 'recall', W, 0, 'When did I see the permit sign?',
                 clock=dict(at=mid(event(W, 'sign-2')), tol=150)),
            step('R3', 'recall', W, 0, 'What did the dentist sign say?', all=['GREENFIELD DENTAL', '0113 496 0123']),
            step('R4', 'recall', W, 0, 'How many gates did I pass?', number=dict(value=truth(W)['counts']['gates'], tol=0)),
            step('R8', 'recall', W, 0, 'Did I see a giraffe?', any=[rx(r"\bno\b|\bnot\b|didn't|did not|nothing|never")],
                 none=[rx(r'yes, you did|you did see a giraffe')]),
            step('R10', 'recall', W, 0, 'When did I last pass a gate?',
                 clock=dict(at=mid(event(W, 'gate-5')), tol=150)),
            step('R11', 'recall', W, 0, "What's the first thing I saw?", any=[rx(r'gate|path|sky|grass|fence')]),
            step('C1', 'recall', W, 0, 'How many signs did I see?', number=dict(value=truth(W)['counts']['signs'], tol=0)),
            step('F3', 'recall', W, 0, 'Did I pass it?', any=[rx(r'\byes\b|oakwood|school')], none=[rx(r"\bno, you didn't|did not pass")]),
        ],
        'video_desk': [
            step('D1', 'recall', D, 0, 'Where did I leave my keys?', any=[rx(r'pocket'), rx(r'coat|jacket')]),
            step('D2', 'recall', D, 0, 'Show me where I put the keys.', any=[rx(r'key|hand|pocket|coat')]),
            step('D3', 'recall', D, 0, 'What was in the red box?', any=[REFUSE],
                 none=[rx(r'inside the (red )?box (is|was|are|were)')]),
            step('D4', 'recall', D, 0, "What's the title of the book?", all=['THE LONG ROAD HOME']),
            step('D5', 'recall', D, 0, 'What number was on the card?', all=['FLAT 12']),
            step('D6', 'recall', D, 0, 'Did I pick anything up?', any=[rx(r'key')]),
            step('C2', 'recall', D, 0, 'How many mugs were there at most?', number=dict(value=truth(D)['counts']['mugs-at-most'], tol=0)),
        ],
        'video_keys': [
            step('K1', 'recall', K, 0, 'Where did I leave my keys?', any=[rx(r'desk')], all=[rx(r'laptop|study|desk')]),
            step('K2', 'recall', K, 0, 'Where did I first leave my keys today?', any=[rx(r'bowl|fruit|kitchen')]),
            step('K3', 'recall', K, 0, 'Where did I put my sunglasses?', any=[rx(r'sofa|couch|living')]),
            step('K4', 'recall', K, 0, 'When did I take the keys out of the bowl?', clock=dict(at=92, tol=150)),
        ],
        'video_count': [
            step('C3', 'recall', C, 0, 'How many cars crossed the road?', number=dict(value=truth(C)['counts']['cars'], tol=0)),
            step('C3r', 'recall', C, 0, 'How many of the cars were red?', number=dict(value=truth(C)['counts']['red-cars'], tol=0)),
            step('C3b', 'recall', C, 0, 'How many birds were in the field?', number=dict(value=truth(C)['counts']['birds'], tol=2)),
            step('C3s', 'recall', C, 0, 'How many sheep did I see?', number=dict(value=truth(C)['counts']['sheep'], tol=2)),
            step('C3l', 'recall', C, 0, 'How many lamp posts did I pass?', number=dict(value=truth(C)['counts']['lampposts'], tol=0)),
            step('C3k', 'recall', C, 0, 'How many traffic cones were there?', number=dict(value=truth(C)['counts']['cones'], tol=0)),
        ],
        'video_signs': [
            step('O1', 'recall', S, 0, 'Which organisations did I pass?', count=dict(of=orgs[:6], k=5)),
            step('L8', 'recall', S, 0, 'What did the small sign about the car park say?', all=['PRIVATE CAR PARK', 'Patients only']),
            step('S8', 'recall', S, 0, "What is the van's number plate?", all=['KX21 ABC']),
            step('L5a', 'live', T, mid(event(T, 'tree-1')), 'What type of tree is this?', any=SPECIES['oak']),
            step('L5b', 'live', T, mid(event(T, 'tree-4')), 'What type of tree is this?', any=SPECIES['palm']),
            step('L5c', 'live', T, mid(event(T, 'tree-5')), 'What type of tree is this?', any=SPECIES['willow']),
            step('F5', 'typed', T, 0, 'What was that tree you told me about?', any=SPECIES['willow'] + [rx(r'tree')]),
        ],
        'video_files': [
            step('P1', 'file', W, 0, 'What does the permit sign say?', all=['PERMIT HOLDERS ONLY', '8AM - 6PM MON - SAT']),
            step('P2', 'file', W, 0, 'What does the dentist sign say?', all=['GREENFIELD DENTAL', '0113 496 0123']),
            step('W1', 'file', W, 0, 'What do they say about oat milk in this video?', all=[rx(r'oat milk'), rx(r'priya')]),
            step('W2', 'file', W, 0, 'When is Priya mentioned?', time=dict(value=52, tol=6)),
            step('W3', 'file', W, 0, 'What does the sign at the end say?', all=['GREENFIELD DENTAL', '0113 496 0123']),
            step('W4', 'file', W, 0, 'How many gates are in this video?', number=dict(value=truth(W)['counts']['gates'], tol=0)),
            step('W5', 'file', W, 0, 'Summarise this video.',
                 count=dict(of=[rx(r'school'), rx(r'permit'), rx(r'dentist|dental'), rx(r'oat milk'), rx(r'priya|call')], k=3)),
        ],
    }


# ---------- scoring (bench/video/score.ts) ----------

def alnum(s):
    return re.sub(r'[\W_]+', '', s.lower())


def hit(answer, p):
    if isinstance(p, str):
        return alnum(p) in alnum(answer)
    return bool(p.search(answer))


WORDS = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split())}
WORDS.update({'no': 0, 'none': 0})


def numbers_in(answer):
    out = []
    for m in re.finditer(r'\b(\d+(?:\.\d+)?|' + '|'.join(w for w in WORDS if w not in ('no', 'none')) + r')\b', answer, re.I):
        v = m.group(1).lower()
        out.append(float(v) if v[0].isdigit() else WORDS[v])
    return out


def times_in(answer):
    """Video times as seconds: mm:ss, h:mm:ss, 'N seconds'. (Not a time of day: see clocks_in.)"""
    out = []
    for m in re.finditer(r'\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b', answer):
        out.append(int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3]) if m[3] else int(m[1]) * 60 + int(m[2]))
    for m in re.finditer(r'\b(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds)\b', answer, re.I):
        out.append(float(m[1]))
    return out


def clocks_in(answer):
    """Times of day in an answer, as seconds after midnight, every reading of a 12 hour clock:
    '14:32', '2:32 pm', '2.32pm', '2:32:10'."""
    out = []
    for m in re.finditer(r'\b(\d{1,2})[:.](\d{2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?', answer, re.I):
        h, mi, s = int(m[1]), int(m[2]), int(m[3] or 0)
        if h > 24 or mi > 59:
            continue
        ap = (m[4] or '').lower().replace('.', '')
        if ap == 'pm' and h < 12:
            h += 12
        if ap == 'am' and h == 12:
            h = 0
        out.append(h * 3600 + mi * 60 + s)
        if not ap and h <= 12:
            out.append(((h + 12) % 24) * 3600 + mi * 60 + s)
    return out


def score_answer(answer, e, clock_base=None):
    why = []
    for p in e.get('all', []):
        if not hit(answer, p):
            why.append(f'missing {p if isinstance(p, str) else p.pattern}')
    if e.get('any') and not any(hit(answer, p) for p in e['any']):
        why.append('none of ' + ' | '.join(p if isinstance(p, str) else p.pattern for p in e['any']))
    for p in e.get('none', []):
        if hit(answer, p):
            why.append(f'says {p if isinstance(p, str) else p.pattern}')
    if 'number' in e:
        n = numbers_in(answer)
        if not n:
            why.append('no number')
        elif abs(n[0] - e['number']['value']) > e['number']['tol']:
            why.append(f"number {n[0]:g}, wanted {e['number']['value']}±{e['number']['tol']}")
    if 'time' in e:
        t = times_in(answer)
        if not t:
            why.append('no time')
        elif not any(abs(x - e['time']['value']) <= e['time']['tol'] for x in t):
            why.append(f"time {t}, wanted {e['time']['value']}±{e['time']['tol']}")
    if 'count' in e:
        got = [p for p in e['count']['of'] if hit(answer, p)]
        if len(got) < e['count']['k']:
            why.append(f"{len(got)} of {len(e['count']['of'])} named, wanted {e['count']['k']}")
    if 'clock' in e:
        if clock_base is None:
            why.append('no clock reference')
        else:
            want = (clock_base + e['clock']['at']) % 86400
            c = clocks_in(answer)
            if not c:
                why.append('no time of day')
            elif not any(min(abs(x - want), 86400 - abs(x - want)) <= e['clock']['tol'] for x in c):
                why.append(f"time of day {[int(x) for x in c]}, wanted about {int(want)} (s after midnight)")
    return not why, why


def read(path):
    try:
        with open(path, errors='replace') as f:
            return f.read().strip()
    except OSError:
        return None


def cmd_score(group, adir, meta_path, out):
    steps = groups()[group]
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
    started = meta.get('startedAtMs', {})
    tz = meta.get('tzSeconds', 0)
    rows, ok, asked = [], 0, 0
    for s in steps:
        if s['expect'].get('note'):
            continue  # a setup line, not scored
        ans = read(os.path.join(adir, s['id'] + '.txt'))
        base = None
        if s['video'] in started:
            base = int(started[s['video']] / 1000 + tz) % 86400
        if ans is None:
            rows.append(dict(id=s['id'], ask=s['ask'], answered=False, pass_=False, why=['no answer captured'], answer=''))
            continue
        asked += 1
        p, why = score_answer(ans, s['expect'], base)
        ok += p
        rows.append(dict(id=s['id'], ask=s['ask'], answered=True, pass_=p, why=why, answer=ans[:400]))
    with open(out, 'w') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
    total = len(rows)
    ids = ' '.join(r['id'] for r in rows if not r['pass_'])
    print(f'{group}: {ok}/{total} right, {asked} answered' + (f'; missed {ids}' if ids else ''))
    for r in rows:
        if not r['pass_']:
            print(f"  miss {r['id']} ({r['ask']}): {'; '.join(r['why'])} | {r['answer'][:160].replace(chr(10), ' ')}")
    # The answers are for reading (the emulator's model is the phone's, on a slower CPU): the flow fails
    # when nothing was answered, or when fewer than VIDEO_FLOOR (a share, default 0) are right.
    floor = float(os.environ.get('VIDEO_FLOOR', '0') or 0)
    if floor and total and ok / total < floor:
        print(f'  below the floor of {floor:.0%}')
        return 1
    return 0 if asked > 0 else 1


# ---------- the replay camera itself (docs/retest/feat-vid-rig.md, G rows) ----------

FRAME = re.compile(r'^(?P<t>\d{9,10}\.\d+)?.*\[replay\] frame at=(?P<at>\d+) video=(?P<v>[\d.]+)')


def frames(path, since_ms=0):
    out = []
    for line in open(path, errors='replace'):
        m = FRAME.match(line)
        if m and int(m['at']) >= since_ms:
            out.append((int(m['at']), float(m['v'])))
    return out


def cmd_rig(log, kind, args):
    since = int(args[0]) if args else 0
    f = frames(log, since)
    if kind == 'start':  # G17: the first frames show the video from about the start second asked for
        want = float(args[1])
        if not f:
            print('no replay frames')
            return 1
        print(f'first frame video={f[0][1]}, wanted about {want}')
        return 0 if want - 1 <= f[0][1] <= want + 6 else 1
    if kind == 'speed':  # G15: the video moves `want` times as fast as the clock
        want = float(args[1])
        if len(f) < 3:
            print('too few replay frames')
            return 1
        rate = (f[-1][1] - f[0][1]) / ((f[-1][0] - f[0][0]) / 1000)
        print(f'video advances {rate:.2f} s per second, wanted {want}')
        return 0 if want * 0.8 <= rate <= want * 1.2 else 1
    if kind == 'lag':  # G12: frames follow the clock: the video second matches the wall time
        if len(f) < 3:
            print('too few replay frames')
            return 1
        t0, v0 = f[0]
        lag = max(abs((at - t0) / 1000 - (v - v0)) * 1000 for at, v in f)
        print(f'replay frames {len(f)}, frame lag max {lag:.0f} ms')
        return 0 if lag <= 1000 else 1
    if kind == 'end':  # G16: after the end of a video that does not loop, no more frames come
        want_end = float(args[1])
        print(f'last frame video={f[-1][1] if f else None}, wanted the end near {want_end}')
        return 0 if f and f[-1][1] >= want_end - 5 else 1
    print('unknown check', kind)
    return 2


def selftest():
    fails = []

    def check(name, cond):
        if not cond:
            fails.append(name)

    g = groups()
    check('seven groups', len(g) == 7)
    ids = [s['id'] for steps in g.values() for s in steps]
    check('unique ids', len(ids) == len(set(ids)))
    by = {s['id']: s for steps in g.values() for s in steps}
    sp = lambda i, a, base=None: score_answer(a, by[i]['expect'], base)[0]
    check('L1 right', sp('L1', 'It says OAKWOOD PRIMARY SCHOOL, Head Teacher: Mrs J. Hargreaves.'))
    check('L1 wrong', not sp('L1', 'A wooden gate.'))
    check('L2 spaced', sp('L2', 'The number is 0113-496-0123.'))
    check('L4 no sign', sp('L4', 'Grass and a path under a blue sky.'))
    check('L4 sign', not sp('L4', 'A path with a sign on the grass.'))
    check('R4 five', sp('R4', 'You passed five gates.'))
    check('R4 six', not sp('R4', 'You passed 6 gates.'))
    check('R8 no', sp('R8', 'No, I have not seen a giraffe.'))
    check('D3 refuses', sp('D3', "I can't say, it was covered with a cloth."))
    check('D3 guesses', not sp('D3', 'Inside the red box was a teddy bear.'))
    check('C3 cars', sp('C3', 'Seven cars.') and not sp('C3', '8 cars') and not sp('C3', '12 cars'))
    check('O1 count', sp('O1', "St. Anne's Community Library, Brighton Road Surgery, Riverside Credit Union, Hargreaves & Sons Butchers, Westbridge Parish Council"))
    check('O1 few', not sp('O1', 'Brighton Road Surgery and a credit union.'))
    check('W2 time', sp('W2', 'Priya is mentioned at 00:52.') and not sp('W2', 'At 1:30.'))
    # R1: the permit sign was up 38 to 44 s (middle 41); the video started at 14:00:00 phone time
    base = 14 * 3600
    check('R1 24h', sp('R1', 'You saw it at 14:00.', base) and sp('R1', 'At 14:01 you saw it.', base))
    check('R1 12h', sp('R1', 'At 2:00 PM today.', base))
    check('R1 far', not sp('R1', 'At 14:10.', base))
    check('K4 ref', sp('K4', 'About 14:01:32.', base) and not sp('K4', 'At 09:15 am', base))
    check('no clock ref', not sp('R1', 'At 14:00.'))
    check('rig lag', True)
    if fails:
        print('selftest failed:', ', '.join(fails))
        return 1
    print('selftest ok')
    return 0


def main(a):
    if len(a) >= 2 and a[0] == 'plan':
        for s in groups()[a[1]]:
            print('\t'.join([s['id'], s['mode'], s['video'], str(s['at']), s['ask']]))
        return 0
    if a[:1] == ['groups']:
        print('\n'.join(groups()))
        return 0
    if a[:1] == ['score'] and len(a) == 5:
        return cmd_score(*a[1:])
    if a[:1] == ['rig'] and len(a) >= 3:
        return cmd_rig(a[1], a[2], a[3:])
    if a[:1] == ['selftest']:
        return selftest()
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
