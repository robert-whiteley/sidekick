#!/usr/bin/env python3
"""Join the blind grades with the key; compare with the first grader. Run only after grades.json is saved.

  unblind-pixel.py            prints per-app mean and passes (score >= 7), agreement with the first grader,
                              and writes results/pixel-2026-12-07-grades-blind.json
"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
BLIND = HERE / "blind"
FIRST = HERE / "results" / "pixel-2026-12-07-grades.json"
OUT = HERE / "results" / "pixel-2026-12-07-grades-blind.json"
PASS = 7
SCORE_KEYS = ("score", "grade", "points", "mark")


def blind_scores():
    key = json.loads((BLIND / "key.json").read_text())
    grades = json.loads((BLIND / "grades.json").read_text())["scores"]
    out = {}
    for tid, labs in grades.items():
        for lab, sc in labs.items():
            out[(tid, key[tid][lab])] = sc
    return out


def first_scores():
    """(task, app) -> score; layout grades/<tNN-topic[-variant]>/<app> = [score, ..., note]."""
    out = {}
    for name, apps in json.loads(FIRST.read_text())["grades"].items():
        m = re.match(r"^(t\d\d)-[a-z]+(?:-(online))?$", name)
        for app, v in apps.items():
            nums = [x for x in v if isinstance(x, (int, float)) and not isinstance(x, bool)]
            if m and nums:
                out[(m.group(1), ("online-" if m.group(2) else "") + app)] = nums[0]
    return out


def main():
    b = blind_scores()
    apps = sorted({a for _, a in b})
    print("Blind grading, per app (mean of tasks, passes = score >= %d)" % PASS)
    summary = {}
    for a in apps:
        s = [v for (t, x), v in b.items() if x == a]
        summary[a] = {"n": len(s), "mean": round(sum(s) / len(s), 2), "passes": sum(v >= PASS for v in s)}
        print(f"  {a:18s} n={len(s):2d} mean={summary[a]['mean']:.2f} passes={summary[a]['passes']}/{len(s)}")
    f = first_scores()
    common = sorted(set(b) & set(f))
    agree = {"matched": len(common), "of": len(b)}
    print(f"First grader scores found for {len(common)} of {len(b)} blind answers")
    dis = []
    if common:
        diffs = [abs(b[k] - f[k]) for k in common]
        agree["mean_abs_diff"] = round(sum(diffs) / len(diffs), 2)
        agree["pass_agreement"] = sum((b[k] >= PASS) == (f[k] >= PASS) for k in common)
        for a in apps:
            fs = [f[k] for k in common if k[1] == a]
            print(f"  first grader {a:18s} mean={sum(fs)/len(fs):.2f} passes={sum(v >= PASS for v in fs)}/{len(fs)}")
        print(f"Mean absolute difference: {agree['mean_abs_diff']}")
        print(f"Same pass/fail verdict: {agree['pass_agreement']}/{len(common)}")
        dis = [(k, b[k], f[k]) for k in common if abs(b[k] - f[k]) >= 2]
        print(f"Disagreements of 2 or more ({len(dis)}):")
        for (t, a), x, y in dis:
            print(f"  {t} {a:18s} blind={x} first={y}")
    agree["disagreements"] = [{"task": t, "app": a, "blind": x, "first": y} for (t, a), x, y in dis]
    OUT.write_text(json.dumps({
        "grader": "blind second grader, text-only; t09 graded from captions (picture quality unseen)",
        "scores": {t: {a: v for (tt, a), v in b.items() if tt == t} for t in sorted({t for t, _ in b})},
        "summary": summary, "agreement": agree,
    }, indent=2) + "\n")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
