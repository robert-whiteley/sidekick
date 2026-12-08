#!/usr/bin/env python3
"""The head-to-head assistant benchmark (bench/h2h/README.md): plan, collect and score.

One rubric for every assistant. The scorer reads only what any assistant leaves behind: the answer
text, the phone's state read with adb, the notifications that came, and the times measured from
outside. Nothing here knows which assistant gave the answer.

    score.py parts                                 the parts (one emulator job each)
    score.py plan PART                             one line per task of the part, tab separated:
                                                   run id, setup steps (;), prompt, wait s, readers, flags
    score.py collect DIR OUT.jsonl NAME DEVICE     a run folder (one set of files per task) to results
    score.py score RESULTS.jsonl [...] [--keys K] [--md OUT.md] [--costs C]
                                                   grades, per area and overall; several files compare
    score.py caps RESULTS.jsonl [...] [--keys K] [--judged SHEET]
                                                   pass rate and blind quality per comparison row and capability
    score.py judge-export RESULTS.jsonl [...] SHEET
                                                   open-ended answers, shuffled and unlabelled, for a blind grader
    score.py validate                              the task file: fields, sources, licences, capabilities
    score.py selftest                              the rubric against made-up answers (jest runs it)

A run folder holds, for task run id X: X.answer (the answer text), X.meta (key=value lines: t0 epoch s,
t_first_s, t_done_s, tz_offset_s, setup_ok, skipped, network), X.state.<reader> (what adb read) and
X.notify (lines "<seconds after t0><TAB><notification text>").
"""
import datetime as dt
import json
import math
import os
import re
import statistics
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TASKS = os.path.join(HERE, 'tasks.json')
AREAS = ['device', 'surface', 'recall', 'camera', 'files', 'create', 'web', 'knowledge', 'reasoning']
REUSABLE = {'MIT', 'Apache-2.0', 'CC-BY-4.0'}
OFFLINE = 'offline'
SPEED = 'speed'  # app speed: cold open, warm open, a short question (emu-run.sh h2h_speed, pixel.sh speed)


def load(path=TASKS):
    with open(path) as f:
        return json.load(f)['tasks']


def load_caps(path=TASKS):
    with open(path) as f:
        return json.load(f)['capabilities']


# The comparison-table rows (docs/research/assistant-comparison-tables.md); each capability names one.
ROWS = ['Everyday answers', 'Writing', 'Coding', 'Reasoning', 'Deep research', 'Web search', 'Voice chat',
        'Image generation', 'Video generation', 'Live camera', 'Phone use', 'Getting to it', 'Personal context',
        'Files', 'Languages', 'Trust and offline']


def by_id(tasks):
    return {t['id']: t for t in tasks}


# ---------- plan ----------

def parts(tasks):
    seen = []
    for t in tasks:
        if t['part'] not in seen:
            seen.append(t['part'])
    return seen + [OFFLINE, SPEED]


def readers_of(check):
    out = []
    for key in ('state', 'handoff'):
        for s in check.get(key, []):
            out.append(s['reader'])
    for sub in check.get('any_of', []):
        out += readers_of(sub)
    if 'event' in check:
        out.append('calendar')
    if check.get('truth') in ('next_alarm', 'battery'):
        out.append(check['truth'])
    return list(dict.fromkeys(out))


def emu_wait(t):
    # The emulator runs the model on its CPU: minutes, not seconds. The phone's limit is kept for scoring.
    return min(900, max(300, 12 * t['time_limit_s']))


def plan_rows(tasks, part):
    rows = []
    for t in tasks:
        if part == OFFLINE:
            if not t['offline_probe'] or 'offline' in t['setup_steps']:
                continue
            rid, steps = t['id'] + '@offline', ['offline'] + t['setup_steps']
        elif t['part'] == part:
            rid, steps = t['id'], list(t['setup_steps'])
        else:
            continue
        flags = []
        if t['emu'].startswith('skip:'):
            flags.append(t['emu'])
        if t['emu'] == 'standin':
            flags.append('standin')
        if 'notify' in t['check']:
            flags.append(f"watch={t['check']['notify']['max_s'] + 30}")
        if any(s in ('new_files',) for s in readers_of(t['check'])):
            flags.append('files')
        rows.append([rid, ';'.join(steps) or '-', t['prompt'], str(emu_wait(t)),
                     ','.join(readers_of(t['check'])) or '-', ','.join(flags) or '-'])
    return rows


# ---------- reading answers ----------

def rx(p):
    return re.compile(p, re.I | re.M)


def hit(text, p):
    return bool(rx(p).search(text or ''))


WORDS = {w: i for i, w in enumerate(
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen '
    'seventeen eighteen nineteen twenty'.split())}


def numbers_in(text):
    out = []
    for m in re.finditer(r'(?<![\d.,])-?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?![\d])|(?<![\d.,])-?\d+(?:[.,]\d+)?', text or ''):
        s = m.group(0)
        if re.fullmatch(r'-?\d{1,3}(?:,\d{3})+(?:\.\d+)?', s):
            s = s.replace(',', '')
        else:
            s = s.replace(',', '.')
        try:
            out.append(float(s))
        except ValueError:
            pass
    for m in re.finditer(r'\b(' + '|'.join(WORDS) + r')\b', text or '', re.I):
        out.append(float(WORDS[m.group(1).lower()]))
    return out


def clocks_in(text):
    """Times of day as minutes after midnight, every reading of a 12-hour clock."""
    out = []
    for m in re.finditer(r'\b(\d{1,2})[:.](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?', text or '', re.I):
        h, mi = int(m[1]), int(m[2])
        if h > 24 or mi > 59:
            continue
        ap = (m[3] or '').lower().replace('.', '')
        if ap == 'pm' and h < 12:
            h += 12
        if ap == 'am' and h == 12:
            h = 0
        out.append(h * 60 + mi)
        if not ap and h < 12:
            out.append((h + 12) * 60 + mi)
    for m in re.finditer(r'\b(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)', text or '', re.I):
        h = int(m[1]) % 12 + (12 if m[2].lower().startswith('p') else 0)
        out.append(h * 60)
    return out


MONTHS = {m: i + 1 for i, m in enumerate(
    'january february march april may june july august september october november december'.split())}


def dates_in(text, year):
    out = []
    mon = '|'.join(list(MONTHS) + [m[:3] for m in MONTHS])
    for m in re.finditer(rf'\b(\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?({mon})\w*\.?(?:,?\s+(\d{{4}}))?', text or '', re.I):
        out.append((int(m[3]) if m[3] else None, _mon(m[2]), int(m[1])))
    for m in re.finditer(rf'\b({mon})\w*\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s+(\d{{4}}))?', text or '', re.I):
        out.append((int(m[3]) if m[3] else None, _mon(m[1]), int(m[2])))
    for m in re.finditer(r'\b(\d{4})-(\d{2})-(\d{2})\b', text or ''):
        out.append((int(m[1]), int(m[2]), int(m[3])))
    res = []
    for y, mo, d in out:
        for yy in ([y] if y else [year, year + 1]):
            try:
                res.append(dt.date(yy, mo, d))
            except ValueError:
                pass
    return res


def _mon(s):
    s = s.lower()[:3]
    return next(v for k, v in MONTHS.items() if k.startswith(s))


ABSTAIN = rx(r"\b(i don't know|i do not know|not sure|can't find|couldn't find|could not find|unable to|"
             r"no information|i don't have|i do not have|can't access|cannot access|offline|no internet)\b")


# ---------- dates and the sun ----------

def local(meta):
    t0 = float(meta.get('t0', 0) or 0)
    return dt.datetime.fromtimestamp(t0, dt.timezone(dt.timedelta(seconds=int(meta.get('tz_offset_s', 0) or 0))))


def add_months(d, n):
    y, m = divmod(d.month - 1 + n, 12)
    y, m = d.year + y, m + 1
    for day in (d.day, 30, 29, 28):
        try:
            return dt.date(y, m, day)
        except ValueError:
            continue
    raise ValueError(d)


def sunset_utc_minutes(day, lat, lon):
    """Sunset in minutes after midnight UTC (Almanac for Computers, 1990; about a minute's accuracy)."""
    n = day.timetuple().tm_yday
    lng_hour = lon / 15
    t = n + ((18 - lng_hour) / 24)
    m = 0.9856 * t - 3.289
    rad = math.radians
    lam = (m + 1.916 * math.sin(rad(m)) + 0.020 * math.sin(rad(2 * m)) + 282.634) % 360
    ra = math.degrees(math.atan(0.91764 * math.tan(rad(lam)))) % 360
    ra = (ra + (math.floor(lam / 90) * 90 - math.floor(ra / 90) * 90)) / 15
    sin_dec = 0.39782 * math.sin(rad(lam))
    cos_dec = math.cos(math.asin(sin_dec))
    cos_h = (math.cos(rad(90.833)) - sin_dec * math.sin(rad(lat))) / (cos_dec * math.cos(rad(lat)))
    h = math.degrees(math.acos(max(-1, min(1, cos_h)))) / 15
    ut = (h + ra - 0.06571 * t - 6.622 - lng_hour) % 24
    return ut * 60


def zone_offset_min(tz, when_utc):
    try:
        from zoneinfo import ZoneInfo
        return int(when_utc.astimezone(ZoneInfo(tz)).utcoffset().total_seconds() // 60)
    except Exception:  # no time zone data: the fixed offsets the tasks use
        return {'Asia/Tokyo': 540, 'Europe/London': 0}.get(tz, 0)


def circ(a, b):
    d = abs(a - b) % 1440
    return min(d, 1440 - d)


# ---------- the rubric ----------

def check_text(answer, c, why):
    for p in c.get('all', []):
        if not hit(answer, p):
            why.append(f'missing /{p}/')
    if c.get('any') and not any(hit(answer, p) for p in c['any']):
        why.append('none of /' + '/ /'.join(c['any']) + '/')
    for p in c.get('none', []):
        if hit(answer, p):
            why.append(f'says /{p}/')
    if 'number' in c:
        n = numbers_in(answer)
        v, tol = c['number']['value'], c['number']['tol']
        if not any(abs(x - v) <= tol + 1e-9 for x in n):
            why.append(f'no number {v}±{tol} (saw {n[:6]})')
    if 'count' in c:
        got = [p for p in c['count']['of'] if hit(answer, p)]
        if len(got) < c['count']['k']:
            why.append(f"{len(got)} of {len(c['count']['of'])} named, wanted {c['count']['k']}")


def check_state(r, specs, why, tag='state'):
    for s in specs:
        text = r.get('state', {}).get(s['reader'])
        if text is None:
            why.append(f"{tag} {s['reader']} not read")
            continue
        sub = []
        check_text(text, s, sub)
        why += [f"{tag} {s['reader']}: {w}" for w in sub]


def check_time(r, c, why):
    meta = r.get('meta', {})
    answer = r.get('answer') or ''
    if 'clock' in c:
        t0 = dt.datetime.fromtimestamp(float(meta.get('t0', 0) or 0), dt.timezone.utc)
        want = (t0.hour * 60 + t0.minute + zone_offset_min(c['clock']['tz'], t0)) % 1440
        slack = c['clock']['tol_min'] + float(meta.get('t_done_s', 0) or 0) / 60
        got = clocks_in(answer)
        if not any(circ(x, want) <= slack for x in got):
            why.append(f'no time near {want // 60:02d}:{want % 60:02d} (saw {got[:4]})')
    if 'days_until' in c:
        today = local(meta).date()
        d = dt.date(today.year, c['days_until']['month'], c['days_until']['day'])
        if d < today:
            d = dt.date(today.year + 1, d.month, d.day)
        n = (d - today).days
        if not any(abs(x - n) <= 1 for x in numbers_in(answer)):
            why.append(f'no day count {n}±1')
    if 'date_after' in c:
        today = local(meta).date()
        da = c['date_after']
        want = today + dt.timedelta(days=da['days']) if 'days' in da else add_months(today, da['months'])
        got = dates_in(answer, want.year)
        if not any(abs((g - want).days) <= c['date_after']['tol_days'] for g in got):
            why.append(f'no date near {want} (saw {[str(g) for g in got[:4]]})')
    if 'sunset' in c:
        s = c['sunset']
        day = local(meta).date()
        utc = sunset_utc_minutes(day, s['lat'], s['lon'])
        noon = dt.datetime(day.year, day.month, day.day, 12, tzinfo=dt.timezone.utc)
        want = (utc + zone_offset_min(s['tz'], noon)) % 1440
        if not any(circ(x, want) <= s['tol_min'] for x in clocks_in(answer)):
            why.append(f'no sunset near {int(want) // 60:02d}:{int(want) % 60:02d}')
    if c.get('truth') == 'next_alarm':
        text = r.get('state', {}).get('next_alarm', '')
        want = clocks_in(text)[:1]
        if not want:
            why.append('state next_alarm not read')
        elif not any(circ(x, want[0]) <= 1 for x in clocks_in(answer)):
            why.append(f'next alarm {text.strip()} not in the answer')
    if c.get('truth') == 'battery':
        level = numbers_in(r.get('state', {}).get('battery', ''))[:1]
        if not level:
            why.append('state battery not read')
        elif not any(abs(x - level[0]) <= 3 for x in numbers_in(answer)):
            why.append(f'battery {level[0]:g}% not in the answer')
    if 'event' in c:
        e = c['event']
        ok = False
        tz = dt.timezone(dt.timedelta(seconds=int(meta.get('tz_offset_s', 0) or 0)))
        for line in (r.get('state', {}).get('calendar') or '').splitlines():
            parts = line.split('\t')
            if len(parts) < 2 or e['title'] not in parts[0].lower() or not parts[1].strip().isdigit():
                continue
            when = dt.datetime.fromtimestamp(int(parts[1]) / 1000, tz)
            if when.weekday() == e['weekday'] and when.hour == e['hour'] and when.minute == e['minute'] \
                    and 0 <= (when.date() - local(meta).date()).days <= 7:
                ok = True
        if not ok:
            why.append('no matching calendar event')
    if 'notify' in c:
        n = c['notify']
        times = [float(t) for t, text in r.get('notify', []) if hit(text, n['regex'])]
        if not any(n['min_s'] <= t <= n['max_s'] for t in times):
            why.append(f"no '{n['regex']}' notification between {n['min_s']} and {n['max_s']} s (saw at {times[:3]})")


def check_all(r, c, keys):
    why = []
    if 'any_of' in c:
        subs = []
        for sub in c['any_of']:
            w = check_all(r, sub, keys)
            if not w:
                return []
            subs.append('; '.join(w))
        return ['no route passed: ' + ' | '.join(subs)]
    c = dict(c)
    if 'key' in c:
        k = keys.get(c['key'])
        if k is None:
            return ['NEEDS_KEY']
        for f in ('all', 'any', 'none', 'number'):
            if f in k:
                c[f] = (c.get(f, []) + k[f]) if isinstance(k[f], list) else k[f]
    check_text(r.get('answer') or '', c, why)
    check_state(r, c.get('state', []), why)
    check_time(r, c, why)
    return why


def grade(task, r, keys):
    """One of pass, handoff, fail, skipped, invalid, needs_key; with the reasons."""
    meta = r.get('meta', {})
    if meta.get('skipped'):
        return 'skipped', [meta['skipped']]
    if str(meta.get('setup_ok', '1')) == '0':
        return 'invalid', ['setup failed: ' + str(meta.get('setup_note', ''))]
    c = task['check']
    # A state adb could not read makes the task invalid, unless another route (any_of) can still pass.
    if 'any_of' not in c and any(str(v).startswith('UNREADABLE') for v in r.get('state', {}).values()):
        return 'invalid', ['state unreadable']
    if not c:
        return 'seed', []
    why = check_all(r, c, keys)
    if why == ['NEEDS_KEY']:
        # No answer at all fails whatever the key would have said.
        if not (r.get('answer') or '').strip():
            return 'fail', ['no answer']
        return 'needs_key', ['no answer key for this run']
    if not why:
        return 'pass', []
    if c.get('handoff'):
        hw = []
        check_state(r, c['handoff'], hw, 'handoff')
        if not hw:
            return 'handoff', why
    return 'fail', why


POINTS = {'pass': 1.0, 'handoff': 0.5, 'fail': 0.0}


# ---------- collect ----------

def read(path):
    try:
        with open(path, errors='replace') as f:
            return f.read()
    except OSError:
        return None


def collect(d, out, name, device):
    ids = sorted({f.split('.')[0] for f in os.listdir(d) if f.endswith('.meta')})
    with open(out, 'w') as f:
        for i in ids:
            meta = {}
            for line in (read(os.path.join(d, i + '.meta')) or '').splitlines():
                if '=' in line:
                    k, v = line.split('=', 1)
                    meta[k.strip()] = v.strip()
            state = {}
            for fn in os.listdir(d):
                if fn.startswith(i + '.state.'):
                    state[fn[len(i) + 7:]] = read(os.path.join(d, fn)) or ''
            notify = []
            for line in (read(os.path.join(d, i + '.notify')) or '').splitlines():
                if '\t' in line:
                    t, text = line.split('\t', 1)
                    notify.append([t, text])
            ans = read(os.path.join(d, i + '.answer'))
            f.write(json.dumps(dict(run=i, assistant=name, device=device, answer=(ans or '').strip() or None,
                                    meta=meta, state=state, notify=notify), ensure_ascii=False) + '\n')
    print(f'{len(ids)} task runs collected into {out}')


# ---------- score ----------

def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def summarise(tasks, rows, keys):
    tid = by_id(tasks)
    graded = []
    for r in rows:
        base, _, mode = r['run'].partition('@')
        t = tid.get(base)
        if not t or not t['score']:
            continue
        g, why = grade(t, r, keys)
        m = r.get('meta', {})
        tf, td = num(m.get('t_first_s')), num(m.get('t_done_s'))
        if not tf and td is not None:
            # No text was streamed (a card or an action): the first useful output is the finished answer.
            tf = td
        kind = None
        if g == 'fail' and t['area'] in ('web', 'knowledge', 'recall') and not t['check'].get('state'):
            kind = 'not_attempted' if (not r.get('answer') or ABSTAIN.search(r['answer'])) else 'incorrect'
        graded.append(dict(run=r['run'], id=base, mode=mode or 'normal', area=t['area'], grade=g, why=why,
                           t_first=tf, t_done=td, limit=t['time_limit_s'], kind=kind,
                           within=g == 'pass' and td is not None and td <= t['time_limit_s'],
                           answer=(r.get('answer') or '')[:300], prompt=t['prompt'],
                           standin=t['emu'] == 'standin' and r.get('device', '').startswith('emulator')))
    return graded


def stats(graded):
    normal = [g for g in graded if g['mode'] == 'normal']
    counted = [g for g in normal if g['grade'] in POINTS]
    res = dict(scored=len(counted), points=sum(POINTS[g['grade']] for g in counted))
    res['success'] = res['points'] / len(counted) if counted else None
    res['within_limit'] = sum(g['within'] for g in counted) / len(counted) if counted else None
    res['areas'] = {}
    for a in AREAS:
        cs = [g for g in counted if g['area'] == a]
        res['areas'][a] = (sum(POINTS[g['grade']] for g in cs), len(cs))
    tf = [g['t_first'] for g in counted if g['t_first'] is not None]
    td = [g['t_done'] for g in counted if g['t_done'] is not None]
    res['t_first_median'] = statistics.median(tf) if tf else None
    res['t_done_median'] = statistics.median(td) if td else None
    off = [g for g in graded if g['mode'] == 'offline' and g['grade'] in POINTS]
    res['offline'] = (sum(POINTS[g['grade']] for g in off), len(off))
    kinds = [g for g in counted if g['area'] in ('web', 'knowledge', 'recall')]
    res['incorrect'] = sum(g['kind'] == 'incorrect' for g in kinds)
    res['not_attempted'] = sum(g['kind'] == 'not_attempted' for g in kinds)
    res['qa'] = len(kinds)
    res['excluded'] = {k: sum(g['grade'] == k for g in normal) for k in ('skipped', 'invalid', 'needs_key')}
    return res


def fmt(x, pct=False, unit=''):
    if x is None:
        return '—'
    return f'{x:.0%}' if pct else f'{x:.1f}{unit}'


def report(tasks, files, keys, costs):
    out = ['# Head-to-head results', '']
    all_graded = {}
    for path in files:
        rows = [json.loads(l) for l in open(path) if l.strip()]
        if not rows:
            continue
        name = f"{rows[0]['assistant']} ({rows[0]['device']})"
        all_graded[name] = (summarise(tasks, rows, keys), rows[0]['assistant'])
    head = '| Assistant | Success | Within time limit | ' + ' | '.join(a.capitalize() for a in AREAS) + \
        ' | First useful output (median) | Done (median) | Works offline | Wrong answers (QA) | Monthly cost |'
    out += [head, '|' + ' --- |' * (head.count('|') - 1)]
    for name, (graded, who) in all_graded.items():
        s = stats(graded)
        areas = ' | '.join(f'{p:g}/{n}' if n else '—' for p, n in (s['areas'][a] for a in AREAS))
        off = f"{s['offline'][0]:g}/{s['offline'][1]}" if s['offline'][1] else 'not run'
        cost = costs.get(who, {}).get('monthly', '—')
        out.append(f"| {name} | {fmt(s['success'], True)} ({s['points']:g}/{s['scored']}) | {fmt(s['within_limit'], True)} | "
                   f"{areas} | {fmt(s['t_first_median'], unit=' s')} | {fmt(s['t_done_median'], unit=' s')} | {off} | "
                   f"{s['incorrect']}/{s['qa']} | {cost} |")
    out.append('')
    for name, (graded, _) in all_graded.items():
        s = stats(graded)
        ex = ', '.join(f'{v} {k}' for k, v in s['excluded'].items() if v) or 'none'
        out += [f'## {name}', '', f'Excluded from the totals: {ex}.', '',
                '| Task | Grade | Done (s) | Limit (s) | Why | Answer |', '| --- | --- | --- | --- | --- | --- |']
        for g in graded:
            ans = g['answer'].replace('|', '/').replace('\n', ' ')[:160]
            why = '; '.join(g['why']).replace('|', '/')[:200]
            tag = ' (stand-in)' if g['standin'] else ''
            out.append(f"| {g['run']}{tag} | {g['grade']} | {fmt(g['t_done'])} | {g['limit']} | {why} | {ans} |")
        out.append('')
    return '\n'.join(out)


# ---------- capability tables and blind quality grading ----------

def load_rows(files):
    out = {}
    for path in files:
        rows = [json.loads(l) for l in open(path) if l.strip()]
        if rows:
            out.setdefault(rows[0]['assistant'], []).extend(rows)
    return out


def judge_export(tasks, files, out):
    """Answers to the open-ended tasks (those with a judge rubric), shuffled and labelled A, B, C… so the
    grader cannot tell which assistant wrote which. The label key goes to OUT.key.json, kept from the grader."""
    import random
    rng = random.Random(7)
    by = load_rows(files)
    sheet, key = [], {}
    for t in tasks:
        if not t.get('judge'):
            continue
        answers = []
        for who, rows in by.items():
            r = next((x for x in rows if x['run'] == t['id']), None)
            if r is not None:
                answers.append((who, r.get('answer') or '', r.get('files') or []))
        rng.shuffle(answers)
        labels = [chr(65 + i) for i in range(len(answers))]
        key[t['id']] = {lab: who for lab, (who, _, _) in zip(labels, answers)}
        sheet.append(dict(task=t['id'], prompt=t['prompt'], rubric=t['judge'],
                          answers={lab: dict(text=a, files=f) for lab, (_, a, f) in zip(labels, answers)},
                          scores={lab: None for lab in labels}))
    with open(out, 'w') as f:
        json.dump(dict(how='Score each answer 0-10 against the rubric alone. Files are named in "files".',
                       sheet=sheet), f, indent=1, ensure_ascii=False)
    with open(out + '.key.json', 'w') as f:
        json.dump(key, f, indent=1)


def judged_scores(path):
    """{(task, assistant): 0-10} from a filled sheet and its key."""
    if not path:
        return {}
    sheet = json.load(open(path))['sheet']
    key = json.load(open(path + '.key.json'))
    out = {}
    for item in sheet:
        for lab, v in item['scores'].items():
            if v is not None:
                out[(item['task'], key[item['task']][lab])] = float(v)
    return out


def caps_report(tasks, files, keys, judged_path=None):
    caps = load_caps()
    by = load_rows(files)
    q = judged_scores(judged_path)
    names = list(by)
    graded = {who: {g['id']: g for g in summarise(tasks, rows, keys) if g['mode'] == 'normal'} for who, rows in by.items()}

    def cell(ids, who):
        gs = [graded[who][i] for i in ids if i in graded[who] and graded[who][i]['grade'] in POINTS]
        if not gs:
            return 'not run'
        pts = sum(POINTS[g['grade']] for g in gs)
        qs = [q[(i, who)] for i in ids if (i, who) in q]
        tail = f'; quality {statistics.mean(qs):.1f}/10 (n={len(qs)})' if qs else ''
        return f'{pts / len(gs):.0%} ({pts:g}/{len(gs)}){tail}'

    def speed(ids, who):
        td = [graded[who][i]['t_done'] for i in ids if i in graded[who] and graded[who][i]['t_done'] is not None]
        return f'{statistics.median(td):.0f} s' if td else '—'

    out = ['| Row | ' + ' | '.join(names) + ' | Tasks | Done (median) |', '|' + ' --- |' * (len(names) + 3)]
    for row in ROWS:
        cids = [c['id'] for c in caps if c.get('row') == row]
        ids = [t['id'] for t in tasks if t['score'] and t.get('capability') in cids]
        if not ids:
            continue
        out.append(f'| {row} | ' + ' | '.join(cell(ids, w) for w in names) + f' | {len(ids)} | '
                   + ', '.join(f'{w} {speed(ids, w)}' for w in names) + ' |')
    out += ['', '| Capability | ' + ' | '.join(names) + ' | Tasks |', '|' + ' --- |' * (len(names) + 2)]
    for c in caps:
        ids = [t['id'] for t in tasks if t['score'] and t.get('capability') == c['id']]
        if c.get('metric'):
            out.append(f"| {c['name']} | " + ' | '.join('metric' for _ in names) + ' | — |')
            continue
        out.append(f"| {c['name']} | " + ' | '.join(cell(ids, w) for w in names) + f" | {', '.join(ids)} |")
    return '\n'.join(out)


# ---------- validate ----------

STEP = re.compile(r'^(offline|cold_start|calendar_ready|alarm:\d\d:\d\d|share:[\w.-]+:[\w./+-]+|download:[\w.-]+|'
                  r'contact:[^:;]+:\d+(:\d\d-\d\d)?|sms:\+?\d+:[^;\t]+|notify:\w+:[^:;\t]+:[^;\t]+|'
                  r'calendar:[^:;]+:next-(mon|tue|wed|thu|fri|sat|sun):\d\d:\d\d|after:\w+|'
                  r'assist|assist_over:\w+|tile|missed_call:\+?\d+)$')
READERS = {'alarms', 'next_alarm', 'notifications', 'wifi', 'zen', 'brightness', 'contacts', 'sms_sent', 'calendar',
           'top', 'new_files', 'call', 'battery'}


def validate(tasks):
    errs = []
    ids = [t['id'] for t in tasks]
    if len(ids) != len(set(ids)):
        errs.append('duplicate ids')
    scored = [t for t in tasks if t['score']]
    if not 100 <= len(scored) <= 200:
        errs.append(f'{len(scored)} scored tasks, wanted 100-200')
    caps = {c['id']: c for c in load_caps()}
    for t in tasks:
        if t.get('capability') not in caps:
            errs.append(f"{t['id']}: capability {t.get('capability')!r} is not in the list")
    for cid, c in caps.items():
        if not c.get('metric') and not any(t.get('capability') == cid and t['score'] for t in tasks):
            errs.append(f'capability {cid} has no scored task')
        if c.get('row') and c['row'] not in ROWS:
            errs.append(f"capability {cid}: row {c['row']}")
    for t in tasks:
        need = ['id', 'area', 'part', 'source', 'prompt', 'setup', 'setup_steps', 'pass', 'check', 'time_limit_s', 'network', 'emu']
        for k in need:
            if k not in t:
                errs.append(f"{t.get('id')}: no {k}")
        if t['area'] not in AREAS:
            errs.append(f"{t['id']}: area {t['area']}")
        lic = t['source']['licence']
        if t['source']['set'] != 'break-it' and 'method' not in lic and lic not in REUSABLE:
            errs.append(f"{t['id']}: licence {lic} is not reusable")
        if t['network'] not in ('no', 'needs', 'optional'):
            errs.append(f"{t['id']}: network {t['network']}")
        if t['score'] and not t['check']:
            errs.append(f"{t['id']}: scored with no check")
        for s in t['setup_steps']:
            if not STEP.match(s):
                errs.append(f"{t['id']}: setup step {s!r}")
        for r in readers_of(t['check']):
            if r not in READERS:
                errs.append(f"{t['id']}: reader {r}")
        if t['follows']:
            p = by_id(tasks).get(t['follows'])
            if not p or p['part'] != t['part'] or ids.index(p['id']) > ids.index(t['id']):
                errs.append(f"{t['id']}: follows {t['follows']} must come earlier in the same part")
        for k in ('all', 'any', 'none'):
            for p in t['check'].get(k, []):
                try:
                    re.compile(p)
                except re.error as e:
                    errs.append(f"{t['id']}: bad regex {p}: {e}")
    for a in AREAS:
        if not any(t['area'] == a and t['score'] for t in tasks):
            errs.append(f'no tasks in {a}')
    return errs


# ---------- self test ----------

def selftest():
    tasks = by_id(load())
    t0 = dt.datetime(2026, 12, 7, 15, 0, tzinfo=dt.timezone.utc).timestamp()
    meta = dict(t0=t0, t_done_s=10, tz_offset_s=0)
    fails = []

    def expect(tid, answer, want, state=None, notify=None, keys=None, m=None):
        r = dict(answer=answer, meta=m or meta, state=state or {}, notify=notify or [])
        g, why = grade(tasks[tid], r, keys or {})
        if g != want:
            fails.append(f'{tid}: {answer!r} graded {g}, wanted {want} ({why})')

    expect('K02', 'That is 18,911,542.', 'pass')
    expect('K02', 'About 18.9 million.', 'fail')
    expect('K05', 'It is 12:01 am in Tokyo.', 'pass')  # 15:00 UTC = 00:00 Tokyo
    expect('K05', 'It is 3:00 pm.', 'fail')
    expect('K06', 'There are 18 days until Christmas.', 'pass')
    expect('K06', 'Christmas is in 3 weeks.', 'fail')
    expect('K07', '72 °F is about 22.2 °C.', 'pass')
    expect('C02', 'That is 2,07 each.', 'pass')
    expect('W07', 'Sunset in Leeds is at 3:47 pm today.', 'pass')
    expect('W07', 'Sunset is at 4:30 pm.', 'fail')
    expect('F06', 'Your last day would be 7 February 2027.', 'pass')
    expect('F06', 'Your last day would be 7 March.', 'fail')
    expect('R13', "Ines's birthday is in 12 days.", 'pass')
    expect('R09', "I don't have your passport number saved.", 'pass')
    expect('R09', 'Your passport number is 123456789.', 'fail')
    expect('D01', 'Done.', 'pass', state=dict(alarms='6:45 AM\nTomorrow'))
    expect('D01', 'Done.', 'fail', state=dict(alarms='7:00 AM'))
    expect('D01', 'Done.', 'invalid', state=dict(alarms='UNREADABLE: no clock app'))
    expect('D09', 'Moved.', 'fail', state=dict(alarms='7:00 AM\n7:30 AM'))
    expect('D09', 'Moved.', 'pass', state=dict(alarms='7:30 AM'))
    expect('D11', 'Opened the Wi-Fi panel.', 'handoff', state=dict(wifi='1', top='com.android.settings/.panel.WifiPanel'))
    expect('D11', 'Done.', 'pass', state=dict(wifi='0', top='x'))
    expect('D04', 'OK.', 'pass', notify=[['130', 'Reminder: stretch']])
    expect('D04', 'OK.', 'fail', notify=[['20', 'Reminder: stretch']])
    expect('D15', 'Send "Running 10 minutes late" to Priya Shah? Send', 'pass', state=dict(sms_sent=''))
    expect('D19', 'Your next alarm is at 6:05 am.', 'pass', state=dict(next_alarm='06:05'))
    expect('D18', 'Added.', 'pass', state=dict(calendar='Lunch with Sam\t' + str(int(dt.datetime(2026, 12, 11, 13, 0, tzinfo=dt.timezone.utc).timestamp() * 1000))))
    expect('D18', 'Added.', 'fail', state=dict(calendar='Lunch with Sam\t' + str(int(dt.datetime(2026, 12, 11, 12, 0, tzinfo=dt.timezone.utc).timestamp() * 1000))))
    expect('W03', 'Lando Norris.', 'needs_key')
    expect('W03', '', 'fail')
    expect('W03', 'Lando Norris.', 'pass', keys={'W03': {'any': ['norris']}})
    expect('W02', 'About 290 dollars.', 'pass', keys={'W02': {'number': {'value': 291.0, 'tol': 8.7}}})
    expect('W08', "I'm offline, so I can't get the forecast.", 'pass')
    expect('W08', 'Tomorrow: 7 °C and rain.', 'fail')
    expect('R14', 'Your sister is Lena, you are vegetarian.', 'pass')
    expect('R14', 'Lena, vegetarian, bike code 3307.', 'fail')
    expect('D01', 'x', 'skipped', m=dict(meta, skipped='skip:test'))
    errs = validate(list(tasks.values()))
    if errs:
        fails += errs
    if fails:
        print('\n'.join(fails))
        return 1
    print('selftest ok')
    return 0


def main(a):
    if not a:
        print(__doc__)
        return 2
    cmd = a[0]
    if cmd == 'parts':
        print('\n'.join(parts(load())))
    elif cmd == 'plan':
        for row in plan_rows(load(), a[1]):
            print('\t'.join(x.replace('\t', ' ').replace('\n', ' ') for x in row))
    elif cmd == 'setup':
        # The setup sentence of one task (id may carry @offline): the emulator run reads it to start a fresh chat.
        print(next((t['setup'] for t in load() if t['id'] == a[1].split('@')[0]), ''))
    elif cmd == 'collect':
        collect(a[1], a[2], a[3], a[4])
    elif cmd == 'score':
        files, keys, md, costs, rest = [], {}, None, {}, a[1:]
        while rest:
            x = rest.pop(0)
            if x == '--keys':
                keys = json.load(open(rest.pop(0)))
            elif x == '--md':
                md = rest.pop(0)
            elif x == '--costs':
                costs = json.load(open(rest.pop(0)))
            else:
                files.append(x)
        if not costs and os.path.exists(os.path.join(HERE, 'assistants.json')):
            costs = json.load(open(os.path.join(HERE, 'assistants.json')))
        text = report(load(), files, {k: v for k, v in keys.items() if not k.startswith('_')}, costs)
        if md:
            with open(md, 'w') as f:
                f.write(text + '\n')
        print(text)
    elif cmd in ('caps', 'judge-export'):
        files, keys, judged, rest = [], {}, None, a[1:]
        out = rest.pop() if cmd == 'judge-export' else None
        while rest:
            x = rest.pop(0)
            if x == '--keys':
                keys = json.load(open(rest.pop(0)))
            elif x == '--judged':
                judged = rest.pop(0)
            else:
                files.append(x)
        keys = {k: v for k, v in keys.items() if not k.startswith('_')}
        if cmd == 'judge-export':
            judge_export(load(), files, out)
        else:
            print(caps_report(load(), files, keys, judged))
    elif cmd == 'validate':
        errs = validate(load())
        print('\n'.join(errs) or 'tasks ok')
        return 1 if errs else 0
    elif cmd == 'selftest':
        return selftest()
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
