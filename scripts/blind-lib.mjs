// What a blind finding is and when it blocks a release (docs/BLIND-TESTING.md). Shared by
// scripts/blind-findings.mjs (prints them) and scripts/blind-presence.mjs (release.yml's check).
//
// blind/findings/<round>.json is an array of findings the judge writes (a paraphrase of the failure,
// never the case's own words):
//   { id, category, severity: crash|wrong action|made-up fact|unhelpful|slow, summary, count,
//     status: open|fixed|owner-decided|model-limit,
//     needs_owner: tradeoff|feature|null,
//     confirmed_run: <run id of the judge's re-run of the same round>      (required for fixed)
//     owner_decided: "YYYY-MM-DD"  and  owner_answer: <short text>        (required for owner-decided;
//                                                                           also what clears needs_owner)
//     evidence: [bench or run ids]                                         (required for model-limit) }
// There is no pass-rate threshold: one unresolved finding blocks, none does not.

export const STATUSES = ['open', 'fixed', 'owner-decided', 'model-limit'];
export const NEEDS = ['tradeoff', 'feature'];
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Groups the findings; every group but `resolved` blocks the release. */
export function classify(list) {
  const g = { fixNow: [], tradeoff: [], feature: [], modelLimit: [], invalid: [], resolved: [] };
  for (const f of Array.isArray(list) ? list : []) {
    const answered = DATE.test(f?.owner_decided ?? '');
    const bad = [];
    if (!f || typeof f !== 'object') {
      g.invalid.push({ id: '?', why: 'not an object' });
      continue;
    }
    if (!STATUSES.includes(f.status)) bad.push(`status must be one of ${STATUSES.join(', ')}`);
    if (f.needs_owner != null && !NEEDS.includes(f.needs_owner))
      bad.push('needs_owner must be tradeoff, feature or null');
    if (f.status === 'fixed' && !f.confirmed_run)
      bad.push("fixed needs confirmed_run (the judge's re-run)");
    if (f.status === 'owner-decided' && !answered)
      bad.push('owner-decided needs owner_decided (a date)');
    if (f.status === 'model-limit' && !(Array.isArray(f.evidence) && f.evidence.length))
      bad.push('model-limit needs evidence (bench or run ids)');
    if (bad.length) {
      g.invalid.push({ ...f, why: bad.join('; ') });
    } else if (f.status === 'model-limit' && !answered) {
      g.modelLimit.push(f);
    } else if (f.needs_owner === 'tradeoff' && !answered) {
      g.tradeoff.push(f);
    } else if (f.needs_owner === 'feature' && !answered) {
      g.feature.push(f);
    } else if (f.status === 'open') {
      g.fixNow.push(f);
    } else {
      g.resolved.push(f);
    }
  }
  return g;
}

export const blocking = (g) =>
  g.fixNow.length + g.tradeoff.length + g.feature.length + g.modelLimit.length + g.invalid.length;

const line = (f) =>
  `  - ${f.id ?? '?'} [${f.severity ?? '?'}, ${f.category ?? '?'}${f.count ? `, x${f.count}` : ''}] ${f.summary ?? ''}${f.why ? ` (${f.why})` : ''}`;

/** The open findings as the session reads them: what to fix, and what waits for the owner. */
export function render(g) {
  const out = [];
  const section = (title, xs) => {
    if (xs.length) out.push(`${title} (${xs.length}):`, ...xs.map(line));
  };
  section('Fix now', g.fixNow);
  section('Waiting for owner (tradeoff)', g.tradeoff);
  section('Waiting for owner (feature)', g.feature);
  section('Model limit awaiting owner', g.modelLimit);
  section('Malformed (counts as open)', g.invalid);
  return out;
}
