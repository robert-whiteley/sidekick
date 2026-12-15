"""Wall time of a model bench: per model pass and per case, from the times.json ask.py wrote.

  python3 -I bench/llm/timing.py BENCH OUT_DIR [--update]

A prompt id is "<case>#<n>": the n-th model pass of that case, so a case's time is the sum of its
passes (the passes of one request run in a row on the phone: that sum is the wait before its
result, for the benches that stop at the decision or the arguments, the time to first output).
Prints median and p90 of both, writes OUT_DIR/timing.json, and compares the median case time with
bench/llm/latency-baseline.json: the median time to first output (and, for the short single-answer
benches, the median total) more than 25% slower fails (exit 1). --update stores this run as
the bench's baseline. A bench with no baseline yet is only reported.

Like with like: free runners differ by about 2x on the same bench and commit (webno 0.46 s against
0.82 s a pass on fd1f70c, 15 Dec), so ask.py records the runner's processor with every pass, the
baseline is kept per processor ({bench: {processor: row}}), and each processor's cases (the parts of
a long bench can run on different ones) are compared only with that processor's baseline. A
processor with no baseline yet, or with fewer than MIN_CASES cases in this run, is only reported.
"""
import json, os, statistics, sys

LIMIT = 1.25
# Fewer cases than this on one processor: too few for a median to gate on.
MIN_CASES = 20
# Benches whose case is one short answer: the total is gated as well as the first output.
TOTAL_GATED = {'decide', 'fill', 'webno', 'facts', 'honest', 'expect-route'}
HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.path.join(HERE, 'latency-baseline.json')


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


def line(row):
    return (
        f"{row['cases']} cases, {row['passes']} passes; pass median {row['pass_median_s']} s "
        f"p90 {row['pass_p90_s']} s; case total median {row['case_median_s']} s p90 {row['case_p90_s']} s; "
        f"first output median {row['first_output_median_s']} s p90 {row['first_output_p90_s']} s"
    )


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    bench, out = args[0], args[1]
    path = os.path.join(out, 'times.json')
    if not os.path.exists(path):
        print(f'timing {bench}: no times.json (nothing was asked)')
        return 0
    times = json.load(open(path))
    row = summary(times)
    # Each case on the processor its passes ran on (one part of a bench runs on one runner).
    by_cpu = {}
    for pid, t in times.items():
        by_cpu.setdefault(t.get('cpu') or 'unknown', {})[pid] = t
    rows = {cpu: summary(ts) for cpu, ts in sorted(by_cpu.items())}
    row['by_cpu'] = rows
    json.dump(row, open(os.path.join(out, 'timing.json'), 'w'), indent=1)
    print(f'timing {bench}: {line(row)}')
    for cpu, r in rows.items():
        print(f'timing {bench} on {cpu}: {line(r)}')
    base = json.load(open(BASELINE)) if os.path.exists(BASELINE) else {}
    if '--update' in sys.argv:
        kept = base.get(bench, {})
        for cpu, r in rows.items():
            if cpu != 'unknown' and r['cases'] >= MIN_CASES:
                kept[cpu] = r
        base[bench] = kept
        # As prettier writes it (the pre-commit check), so a stored baseline commits as it is.
        with open(BASELINE, 'w') as f:
            f.write(json.dumps(base, indent=2, sort_keys=True) + '\n')
        print(f'timing {bench}: baseline stored for {", ".join(kept) or "no processor"}')
        return 0
    # The gate is on the first output; the total is gated too only for the benches whose case is a
    # single short answer (TOTAL_GATED), never for research, agent or multi-step work.
    checks = [('first output', 'first_output_median_s')]
    if bench in TOTAL_GATED:
        checks.append(('total', 'case_median_s'))
    failed = False
    for cpu, r in rows.items():
        b = base.get(bench, {}).get(cpu)
        if not b:
            print(f'timing {bench} on {cpu}: no baseline for this processor yet (reported only)')
            continue
        if r['cases'] < MIN_CASES:
            print(f'timing {bench} on {cpu}: {r["cases"]} cases, too few to gate on (reported only)')
            continue
        for name, key in checks:
            now, was = r[key], b.get(key, 0)
            if was and now > was * LIMIT:
                print(f'timing {bench} on {cpu}: FAIL median {name} {now} s is {now / was - 1:.0%} over the baseline {was} s (limit 25%)')
                failed = True
            else:
                print(f'timing {bench} on {cpu}: median {name} {now} s against baseline {was} s: ok')
    return 1 if failed else 0


sys.exit(main())
