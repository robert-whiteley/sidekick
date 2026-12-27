"""Speed of a model bench, from the times.json ask.py wrote.

  python3 -I bench/llm/timing.py BENCH OUT_DIR
  python3 -I bench/llm/timing.py --refresh RUN_ID --pr N --reason "why"   (new baseline, see below)

A prompt id is "<case>#<n>": the n-th model pass of that case. Prints median and p90 per pass, per
case (a case's passes run in a row on the phone, so their sum is the wait) and to the first output,
writes OUT_DIR/timing.json, and compares with bench/llm/latency-baseline.json. It fails (exit 1) on:
- passes: more than 25% more model passes for the cases both runs have;
- seconds: more than 25% more seconds a pass, over those cases, than the figure stored for this
  processor model. Free runners differ by 2x, so a processor without a stored figure is checked on
  passes only, and the log says so.
A bench with no baseline is only reported.

The baseline is refreshed by hand, with a reason, when a change is meant to cost more: --refresh
reads the "timing-cases" lines a finished run printed (gh api, job logs), prints old and new side
by side and stores the new figures with the run, the pull request and the reason. A processor the
run did not have keeps its figure. A run of code older than this check prints no such line: rescore
it first (model-benches.yml, "rescore") and name the rescore run. Never to turn a run green.
"""
import base64, json, os, re, statistics, subprocess, sys, zlib

LIMIT = 1.25
# Fewer cases than this in both runs: too few to gate on.
MIN_CASES = 20
HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.environ.get('TIMING_BASELINE') or os.path.join(HERE, 'latency-baseline.json')


def pct(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(p * (len(xs) - 1))))] if xs else 0.0


def by_case(times):
    """{case: its passes' times, in order}."""
    cases = {}
    for pid, t in times.items():
        case, _, n = pid.rpartition('#')
        cases.setdefault(case or pid, []).append((int(n) if n.isdigit() else 0, t))
    return {c: [t for _, t in sorted(ps, key=lambda x: x[0])] for c, ps in cases.items()}


def summary(times):
    """The row for these passes ({prompt id: {secs, ttft?}}): per pass, per case, to first output."""
    cases = by_case(times)
    passes = [float(t['secs']) for t in times.values()]
    case_times, first_outputs = [], []
    for ps in cases.values():
        case_times.append(sum(float(t['secs']) for t in ps))
        # Time to first output: every pass of a case but the last runs before anything shows, and
        # the last pass shows its first token after its own ttft (the answer streams from there). A
        # bench whose last pass is a decision or a tool's arguments (decide, fill) has no ttft to
        # show: the whole case is the wait, so it falls back to the total (no 'ttft' recorded).
        before = sum(float(t['secs']) for t in ps[:-1])
        first_outputs.append(before + float(ps[-1].get('ttft') or ps[-1]['secs']))
    return {
        'passes': len(passes),
        'cases': len(case_times),
        'pass_median_s': round(statistics.median(passes), 3) if passes else 0,
        'pass_p90_s': round(pct(passes, 0.9), 3),
        'case_median_s': round(statistics.median(case_times), 3) if case_times else 0,
        'case_p90_s': round(pct(case_times, 0.9), 3),
        'first_output_median_s': round(statistics.median(first_outputs), 3) if first_outputs else 0,
        'first_output_p90_s': round(pct(first_outputs, 0.9), 3),
        'passes_per_case_median': statistics.median([len(ps) for ps in cases.values()]) if cases else 0,
    }


def seconds_per_pass(cases, names):
    """{processor: mean seconds a pass} over the named cases."""
    by_cpu = {}
    for c in names:
        for t in cases[c]:
            if (t.get('cpu') or 'unknown') != 'unknown':
                by_cpu.setdefault(t['cpu'], []).append(float(t['secs']))
    return {cpu: round(statistics.mean(xs), 3) for cpu, xs in sorted(by_cpu.items())}


def figures(times):
    """What a baseline keeps of a run: each case's passes, and each processor's seconds a pass."""
    cases = by_case(times)
    return {'cases': {c: len(ps) for c, ps in cases.items()}, 'secs': seconds_per_pass(cases, cases)}


def packed(row):
    return base64.b64encode(zlib.compress(json.dumps(row, separators=(',', ':')).encode(), 9)).decode()


def unpacked(text):
    return json.loads(zlib.decompress(base64.b64decode(text)))


def load():
    if not os.path.exists(BASELINE):
        return {}
    with open(BASELINE, encoding='utf-8') as f:
        return json.load(f)


def save(base):
    # A case a line: a changed one is one line in the diff. Not prettier's own layout, so the file
    # is in .prettierignore.
    def entry(bench, row):
        head = ''.join(f'"{k}": {json.dumps(row[k], ensure_ascii=False)},\n' for k in ('run', 'pr', 'reason', 'secs'))
        cases = ',\n'.join(f'{json.dumps(c, ensure_ascii=False)}: {n}' for c, n in sorted(row['cases'].items()))
        return f'{json.dumps(bench)}: {{\n{head}"cases": {{\n{cases}\n}}}}'

    with open(BASELINE, 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(entry(b, r) for b, r in sorted(base.items())) + '\n}\n')


def gh(path):
    got = subprocess.run(['gh', 'api', path], capture_output=True, encoding='utf-8', errors='replace')
    if got.returncode:
        sys.exit(f'gh api {path} failed: {got.stderr.strip()}')
    return got.stdout


def run_logs(run):
    """The logs of a run's finished jobs. TIMING_LOG: a saved log instead (the tests)."""
    if os.environ.get('TIMING_LOG'):
        with open(os.environ['TIMING_LOG'], encoding='utf-8') as f:
            return [f.read()]
    repo = 'repos/{owner}/{repo}/actions'
    jobs, page = [], 1
    while True:
        got = json.loads(gh(f'{repo}/runs/{run}/jobs?per_page=100&page={page}'))['jobs']
        jobs += got
        if len(got) < 100:
            break
        page += 1
    return [gh(f'{repo}/jobs/{j["id"]}/logs') for j in jobs if j['conclusion'] in ('success', 'failure')]


def refresh(run, pr, reason):
    found = {}
    for log in run_logs(run):
        for bench, text in re.findall(r'timing-cases ([a-z-]+) ([A-Za-z0-9+/=]+)', log):
            found[bench] = unpacked(text)
    if not found:
        sys.exit(f'run {run} printed no "timing-cases" line (rescore it first: see bench/llm/timing.py)')
    base = load()
    for bench, now in sorted(found.items()):
        old = base.get(bench, {'cases': {}, 'secs': {}})
        print(f'timing {bench}: baseline from run {run}\n  {"":<52}{"old":>8}{"new":>8}')

        def row(name, was, new, form):
            print(f'  {name:<52}' + ''.join(f'{format(x, form) if x is not None else "-":>8}' for x in (was, new)))

        def mean(cases):
            return statistics.mean(cases) if cases else None

        shared = [c for c in now['cases'] if c in old['cases']]
        row('cases', len(old['cases']) or None, len(now['cases']), 'd')
        row(f'passes a case ({len(shared)} cases in both)',
            mean([old['cases'][c] for c in shared]), mean([now['cases'][c] for c in shared]), '.2f')
        row('passes a case (all)', mean(list(old['cases'].values())), mean(list(now['cases'].values())), '.2f')
        for cpu in sorted({*old['secs'], *now['secs']}):
            row(f's a pass, {cpu}'[:52], old['secs'].get(cpu), now['secs'].get(cpu), '.3f')
        base[bench] = {'run': run, 'pr': pr, 'reason': reason, 'cases': now['cases'],
                       'secs': dict(sorted({**old['secs'], **now['secs']}.items()))}
    save(base)


def check(bench, times, base):
    """Prints the comparison with the baseline; True when it fails."""
    b = base.get(bench)
    if not b:
        print(f'timing {bench}: no baseline yet (reported only)')
        return False
    cases = by_case(times)
    shared = [c for c in cases if c in b['cases']]
    if len(shared) < MIN_CASES:
        print(f'timing {bench}: {len(shared)} cases in both runs, too few to gate on (reported only)')
        return False

    def gate(what, now, was, digits, over):
        by = now / was - 1
        bad = now > was * LIMIT
        print(f'timing {bench}: {"FAIL" if bad else "ok"}, {now:.{digits}f} {what} against '
              f'{was:.{digits}f} stored ({by:+.0%}, limit +25%) {over}')
        return bad

    failed = gate('model passes a case', sum(len(cases[c]) for c in shared) / len(shared),
                  sum(b['cases'][c] for c in shared) / len(shared), 2, f'over the {len(shared)} cases in both runs')
    now = seconds_per_pass(cases, shared)
    if not now:
        print(f'timing {bench}: processor unknown, checked on passes only')
    for cpu, secs in now.items():
        if cpu not in b['secs']:
            print(f'timing {bench}: no stored figure for {cpu} ({secs} s a pass), checked on passes only')
        elif gate('s a pass', secs, b['secs'][cpu], 3, f'on {cpu}'):
            failed = True
    return failed


def line(r):
    return (
        f"{r['cases']} cases, {r['passes']} passes; pass median {r['pass_median_s']} s "
        f"p90 {r['pass_p90_s']} s; case total median {r['case_median_s']} s p90 {r['case_p90_s']} s; "
        f"first output median {r['first_output_median_s']} s p90 {r['first_output_p90_s']} s"
    )


def main():
    argv = sys.argv[1:]
    if '--refresh' in argv:
        opts = dict(zip(argv[::2], argv[1::2]))
        if len(argv) != 6 or set(opts) != {'--refresh', '--pr', '--reason'} or not all(opts.values()):
            sys.exit('usage: timing.py --refresh RUN_ID --pr N --reason "why"')
        refresh(int(opts['--refresh']), int(opts['--pr']), opts['--reason'])
        return 0
    bench, out = argv
    path = os.path.join(out, 'times.json')
    if not os.path.exists(path):
        print(f'timing {bench}: no times.json (nothing was asked)')
        return 0
    with open(path, encoding='utf-8') as f:
        times = json.load(f)
    row = summary(times)
    by_cpu = {}
    for pid, t in times.items():
        by_cpu.setdefault(t.get('cpu') or 'unknown', {})[pid] = t
    row['by_cpu'] = {cpu: summary(ts) for cpu, ts in sorted(by_cpu.items())}
    with open(os.path.join(out, 'timing.json'), 'w') as f:
        json.dump(row, f, indent=1)
    print(f'timing {bench}: {line(row)}')
    for cpu, r in row['by_cpu'].items():
        print(f'timing {bench} on {cpu}: {line(r)}')
    print(f'timing-cases {bench} {packed(figures(times))}')
    return 1 if check(bench, times, load()) else 0


sys.exit(main())
