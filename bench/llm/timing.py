"""Wall time of a model bench: per model pass and per case, from the times.json ask.py wrote.

  python3 -I bench/llm/timing.py BENCH OUT_DIR [--update]

A prompt id is "<case>#<n>": the n-th model pass of that case, so a case's time is the sum of its
passes (the passes of one request run in a row on the phone: that sum is the wait before its
result, for the benches that stop at the decision or the arguments, the time to first output).
Prints median and p90 of both, writes OUT_DIR/timing.json, and compares the median case time with
bench/llm/latency-baseline.json: more than 25% slower fails (exit 1). --update stores this run as
the bench's baseline. A bench with no baseline yet is only reported.
"""
import json, os, statistics, sys

LIMIT = 1.25
HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.path.join(HERE, 'latency-baseline.json')


def pct(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(p * (len(xs) - 1))))] if xs else 0.0


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    bench, out = args[0], args[1]
    path = os.path.join(out, 'times.json')
    if not os.path.exists(path):
        print(f'timing {bench}: no times.json (nothing was asked)')
        return 0
    times = json.load(open(path))
    passes, cases = [], {}
    for pid, t in times.items():
        secs = float(t['secs'])
        passes.append(secs)
        cases[pid.rsplit('#', 1)[0]] = cases.get(pid.rsplit('#', 1)[0], 0.0) + secs
    case_times = list(cases.values())
    row = {
        'passes': len(passes),
        'cases': len(case_times),
        'pass_median_s': round(statistics.median(passes), 3) if passes else 0,
        'pass_p90_s': round(pct(passes, 0.9), 3),
        'case_median_s': round(statistics.median(case_times), 3) if case_times else 0,
        'case_p90_s': round(pct(case_times, 0.9), 3),
        'passes_per_case_median': statistics.median(
            [sum(1 for k in times if k.rsplit('#', 1)[0] == c) for c in cases]
        ) if cases else 0,
    }
    json.dump(row, open(os.path.join(out, 'timing.json'), 'w'), indent=1)
    print(
        f"timing {bench}: {row['cases']} cases, {row['passes']} passes; pass median {row['pass_median_s']} s "
        f"p90 {row['pass_p90_s']} s; case median {row['case_median_s']} s p90 {row['case_p90_s']} s"
    )
    base = json.load(open(BASELINE)) if os.path.exists(BASELINE) else {}
    if '--update' in sys.argv:
        base[bench] = row
        json.dump(base, open(BASELINE, 'w'), indent=1, sort_keys=True)
        print(f'timing {bench}: baseline stored')
        return 0
    b = base.get(bench)
    if not b:
        print(f'timing {bench}: no baseline yet (run with --update to store this one)')
        return 0
    now, was = row['case_median_s'], b['case_median_s']
    if was and now > was * LIMIT:
        print(f'timing {bench}: FAIL median case time {now} s is {now / was - 1:.0%} over the baseline {was} s (limit 25%)')
        return 1
    print(f'timing {bench}: median case time {now} s against baseline {was} s: ok')
    return 0


sys.exit(main())
