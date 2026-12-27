"""Wall time of a model bench: per model pass and per case, from the times.json ask.py wrote.

  python3 -I bench/llm/timing.py BENCH OUT_DIR [--update]
  python3 -I bench/llm/timing.py BENCH --from-log LOG    (store the baseline a run printed)

A prompt id is "<case>#<n>": the n-th model pass of that case, so a case's time is the sum of its
passes (the passes of one request run in a row on the phone: that sum is the wait before its
result, for the benches that stop at the decision or the arguments, the time to first output).
Prints median and p90 of both, writes OUT_DIR/timing.json, and compares with
bench/llm/latency-baseline.json: more than 25% slower to the first output (and, for the short
single-answer benches, in total) fails (exit 1). A bench with no baseline is only reported.

Like with like, in two ways:
- The runner. Free runners differ by about 2x on the same bench and commit, so ask.py times a fixed
  short pass of its own in the same job (the probe) and a time is counted in probes, not seconds.
  One baseline then serves every processor, one never seen before included.
- The cases. The baseline holds every case, and only cases both runs have are compared, by the sum
  of their times. The median of all cases went from two passes to three as cases were added and
  checks came in, and failed every run on main by 38 to 51% while a pass took as long as before.
A real slowdown still fails: longer prompts or replies, or more passes for the same cases. What the
probe itself would hide (a slower runtime or model) is printed: the probe against the one stored for
that processor.

A run prints its cases in one "timing-cases" line, as a cloud session can't fetch the artefacts:
--from-log stores the baseline from a saved job log. LATENCY_UPDATE=1 (run.sh) stores this run's.
"""
import base64, json, os, statistics, sys, zlib

LIMIT = 1.25
# Fewer cases than this in both runs: too few to gate on.
MIN_CASES = 20
# Benches whose case is one short answer: the total is gated as well as the first output.
TOTAL_GATED = {'decide', 'fill', 'webno', 'facts', 'honest', 'expect-route'}
HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.environ.get('TIMING_BASELINE') or os.path.join(HERE, 'latency-baseline.json')


def pct(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(p * (len(xs) - 1))))] if xs else 0.0


def summary(times):
    """The row for these passes ({prompt id: {secs, ttft?}}): per pass, per case, to first output."""
    by_case = {}
    for pid, t in times.items():
        case, _, n = pid.rpartition('#')
        by_case.setdefault(case or pid, []).append((int(n) if n.isdigit() else 0, t))
    passes = [float(t['secs']) for t in times.values()]
    case_times, first_outputs = [], []
    for ps in by_case.values():
        ps.sort(key=lambda x: x[0])
        case_times.append(sum(float(t['secs']) for _, t in ps))
        # Time to first output: every pass of a case but the last runs before anything shows, and
        # the last pass shows its first token after its own ttft (the answer streams from there). A
        # bench whose last pass is a decision or a tool's arguments (decide, fill) has no ttft to
        # show: the whole case is the wait, so it falls back to the total (no 'ttft' recorded).
        last = ps[-1][1]
        before = sum(float(t['secs']) for _, t in ps[:-1])
        first_outputs.append(before + (float(last['ttft']) if last.get('ttft') else float(last['secs'])))
    return {
        'passes': len(passes),
        'cases': len(case_times),
        'pass_median_s': round(statistics.median(passes), 3) if passes else 0,
        'pass_p90_s': round(pct(passes, 0.9), 3),
        'case_median_s': round(statistics.median(case_times), 3) if case_times else 0,
        'case_p90_s': round(pct(case_times, 0.9), 3),
        'first_output_median_s': round(statistics.median(first_outputs), 3) if first_outputs else 0,
        'first_output_p90_s': round(pct(first_outputs, 0.9), 3),
        'passes_per_case_median': statistics.median([len(ps) for ps in by_case.values()]) if by_case else 0,
    }


def in_probes(times):
    """{case: [first output, total]} in probes (this job's own fixed pass); cases with none left out."""
    by_case = {}
    for pid, t in times.items():
        case, _, n = pid.rpartition('#')
        by_case.setdefault(case or pid, []).append((int(n) if n.isdigit() else 0, t))
    out = {}
    for case, ps in by_case.items():
        if not all(t.get('probe') for _, t in ps):
            continue
        ps.sort(key=lambda x: x[0])
        cost = [float(t['secs']) / t['probe'] for _, t in ps]
        last = ps[-1][1]
        first = sum(cost[:-1]) + (float(last['ttft']) / last['probe'] if last.get('ttft') else cost[-1])
        out[case] = [round(first, 2), round(sum(cost), 2)]
    return out


def probes(times):
    """{processor: median probe seconds}."""
    by_cpu = {}
    for t in times.values():
        if t.get('probe') and t.get('cpu', 'unknown') != 'unknown':
            by_cpu.setdefault(t['cpu'], []).append(t['probe'])
    return {cpu: round(statistics.median(xs), 4) for cpu, xs in sorted(by_cpu.items())}


def packed(row):
    return base64.b64encode(zlib.compress(json.dumps(row, separators=(',', ':')).encode(), 9)).decode()


def unpacked(text):
    return json.loads(zlib.decompress(base64.b64decode(text)))


def store(base, bench, row):
    base[bench] = {'cases': dict(sorted(row['cases'].items())), 'probes': row['probes']}
    # A case a line: a changed one is one line in the diff. Not prettier's own layout, so the file
    # is in .prettierignore.
    with open(BASELINE, 'w') as f:
        f.write('{\n' + ',\n'.join(
            f'{json.dumps(b)}: {{"probes": {json.dumps(r["probes"])}, "cases": {{\n'
            + ',\n'.join(f'{json.dumps(c, ensure_ascii=False)}: {json.dumps(v)}' for c, v in r['cases'].items())
            + '\n}}' for b, r in sorted(base.items())) + '\n}\n')
    print(f'timing {bench}: baseline stored, {len(row["cases"])} cases')


def line(row):
    return (
        f"{row['cases']} cases, {row['passes']} passes; pass median {row['pass_median_s']} s "
        f"p90 {row['pass_p90_s']} s; case total median {row['case_median_s']} s p90 {row['case_p90_s']} s; "
        f"first output median {row['first_output_median_s']} s p90 {row['first_output_p90_s']} s"
    )


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    bench = args[0]
    base = json.load(open(BASELINE)) if os.path.exists(BASELINE) else {}
    if '--from-log' in sys.argv:
        mark = f'timing-cases {bench} '
        found = [l.split(mark, 1)[1].strip() for l in open(args[1], encoding='utf-8') if mark in l]
        if not found:
            sys.exit(f'no "{mark.strip()}" line in {args[1]}')
        store(base, bench, unpacked(found[-1]))
        return 0
    out = args[1]
    path = os.path.join(out, 'times.json')
    if not os.path.exists(path):
        print(f'timing {bench}: no times.json (nothing was asked)')
        return 0
    times = json.load(open(path))
    row = summary(times)
    by_cpu = {}
    for pid, t in times.items():
        by_cpu.setdefault(t.get('cpu') or 'unknown', {})[pid] = t
    rows = {cpu: summary(ts) for cpu, ts in sorted(by_cpu.items())}
    row['by_cpu'] = rows
    json.dump(row, open(os.path.join(out, 'timing.json'), 'w'), indent=1)
    print(f'timing {bench}: {line(row)}')
    for cpu, r in rows.items():
        print(f'timing {bench} on {cpu}: {line(r)}')
    now = {'cases': in_probes(times), 'probes': probes(times)}
    b = base.get(bench)
    if b or '--update' in sys.argv or bench in TOTAL_GATED:
        print(f'timing-cases {bench} {packed(now)}')
    if '--update' in sys.argv:
        store(base, bench, now)
        return 0
    if not b:
        print(f'timing {bench}: no baseline yet (reported only)')
        return 0
    for cpu, p in now['probes'].items():
        was = b['probes'].get(cpu)
        note = f', {p / was - 1:+.0%} against the one stored' if was else ', none stored for this processor'
        print(f'timing {bench} on {cpu}: probe {p} s{note}')
    shared = [c for c in now['cases'] if c in b['cases']]
    if len(shared) < MIN_CASES:
        print(f'timing {bench}: {len(shared)} cases in both runs, too few to gate on (reported only)')
        return 0
    # The gate is on the first output; the total is gated too only for the benches whose case is a
    # single short answer (TOTAL_GATED), never for research, agent or multi-step work.
    failed = False
    for name, i in [('first output', 0)] + ([('total', 1)] if bench in TOTAL_GATED else []):
        took, was = (sum(x[c][i] for c in shared) / len(shared) for x in (now['cases'], b['cases']))
        by = took / was - 1 if was else 0
        bad = by > LIMIT - 1
        failed = failed or bad
        print(f'timing {bench}: {"FAIL" if bad else "ok"}, mean {name} {took:.2f} probes against {was:.2f} '
              f'({by:+.0%}, limit +25%) over the {len(shared)} cases in both runs')
    return 1 if failed else 0


sys.exit(main())
