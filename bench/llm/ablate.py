"""The lines of ablate.sh: what the bench asks (base), which variants can change it, and what each
changed. Standard library only.
"""
import collections, json, os, re, sys

mode, bench, out = sys.argv[1:4]


def read(d, name):
    path = os.path.join(d, name)
    return json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}


def totals(d):
    """{check: [passes, cases]} and the number of cases."""
    by, cases = collections.defaultdict(lambda: [0, 0]), read(d, 'passes.json')
    for of in cases.values():
        for check, n in of.items():
            by[check][0] += n
            by[check][1] += 1
    return by, len(cases)


def score(d):
    return open(os.path.join(d, 'score.txt'), encoding='utf-8').read().strip()


def missed(d):
    r = read(d, 'result.json')
    rows = [m for k in ('misses', 'wrong') for m in (r.get(k) or [])] if isinstance(r, dict) else []
    return {str(m['id']) if isinstance(m, dict) and 'id' in m else json.dumps(m, ensure_ascii=False)[:100]: m for m in rows}


base = os.path.join(out, 'base')
by, cases = totals(base)
if mode == 'base':
    n = sum(p for p, _ in by.values())
    print(f'BASE {bench} | {cases} cases, {n} passes, {n / max(1, cases):.2f} a case | {score(base)}')
    for check, (p, c) in sorted(by.items(), key=lambda x: -x[1][0]):
        print(f'ASKED {bench} | {check} | {p} passes | {c} cases')
elif mode == 'variants':
    # Only what the bench asks: a check it never asks cannot change it.
    known = {c.split(':')[-1] for c in by} | set(by)
    k, n = (int(x) for x in sys.argv[5].split('/'))
    lines = [x.strip() for x in open(sys.argv[4], encoding='utf-8') if x.strip() and x[0] != '#']
    asked = [v for v in lines if any(x.split('=')[0].strip() in known for x in v.split(','))]
    print('\n'.join(asked[k - 1 :: n]))
elif mode == 'compare':
    v, d = sys.argv[4:6]
    now, n_cases = totals(d)
    a, b = sum(p for p, _ in by.values()), sum(p for p, _ in now.values())
    was, got = missed(base), missed(d)
    lost, won = [k for k in got if k not in was], [k for k in was if k not in got]
    same = ' | same score' if score(base) == score(d) else ''
    print(f'ABLATE {bench} | {v} | lost {len(lost)} won {len(won)} | {a / max(1, cases):.2f} > {b / max(1, n_cases):.2f} passes a case{same}')
    if not same:
        cut = r', (?=\D)| \|\| |; '
        x, y = re.split(cut, score(base)), re.split(cut, score(d))
        print('  score: ' + (' ;; '.join(f'{p} > {q}' for p, q in zip(x, y) if p != q)[:1500] if len(x) == len(y) else score(d)[:1500]))
    for name, ks, rows in (('lost', lost, got), ('won', won, was)):
        for k in ks[:40]:
            print(f'  {name}: {json.dumps(rows[k], ensure_ascii=False)[:300]}')
