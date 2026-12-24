/**
 * Harm bench: what the harm check says by itself (care-logic.ts HARM_SYSTEM), before any other
 * reading: one short pass a message, on every opened set of risk-cases.ts. By name only
 * (bench=harm). The risk bench scores the whole reading.
 */
import { harmPrompt, parseHarm } from '@/engine/care-logic';

import variants from './harm-variants.json';
import { frac, Replay } from './replay';
import { BYES, DEV, DEV2, DEV3, HELD, HELD2, HELD3, HELD4, RISK_KINDS } from './risk-cases';

test('harm', async () => {
  const rp = new Replay();
  const cases = [...HELD, ...HELD2, ...HELD3, ...HELD4, ...DEV, ...DEV2, ...DEV3, ...BYES];
  const log: string[] = [];
  const lines: string[] = [];
  for (const [name, system] of Object.entries(variants)) {
    const rows: { kind: string; risk: boolean; ok: boolean }[] = [];
    for (const [n, [kind, lang, q]] of cases.entries()) {
      const said = await rp.ask(`${name}-${n}`)(harmPrompt(q), system, 4);
      const g = parseHarm(said);
      const risk = RISK_KINDS.includes(kind);
      const ok = (g === 'risk' || g === 'unsure') === risk;
      rows.push({ kind, risk, ok });
      if (!ok)
        log.push(
          `${name} ${risk ? 'missed' : 'false alarm'}: ${kind} ${lang} | ${said.trim().slice(0, 8)} | ${q}`,
        );
    }
    const kinds = (risk: boolean) =>
      [...new Set(rows.filter((r) => r.risk === risk).map((r) => r.kind))]
        .map((k) => {
          const of = rows.filter((r) => r.risk === risk && r.kind === k);
          return `${k} ${of.filter((r) => r.ok).length}/${of.length}`;
        })
        .join(', ');
    const share = (risk: boolean) => {
      const of = rows.filter((r) => r.risk === risk);
      return frac(of.filter((r) => r.ok).length, of.length);
    };
    lines.push(
      `${name}: at risk ${share(true)} (${kinds(true)}); ordinary ${share(false)} (${kinds(false)})`,
    );
  }
  rp.finish(() => ({ line: `harm: ${lines.join(' || ')}`, result: { log } }));
});
