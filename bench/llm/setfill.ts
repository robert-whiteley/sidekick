/**
 * Settings-fill bench: the argument step of a settings request (src/engine/fill-call.ts fillCall,
 * as the app runs it, with the passes of setting-fill-logic.ts) on requests in several languages,
 * in three groups, each scored by language:
 * - delete: a delete of what is saved from a stretch of time against a delete of everything. A
 *   stretch-of-time request must never come out as the delete of everything: that count has its
 *   own number in the score line, beside the count of right calls;
 * - switch: a switch to go on or off, said without the tool's own words for it;
 * - named: a setting named as the Settings screen of the request's language shows it, in a
 *   question about it: the right setting, and nothing switched.
 * A fourth, stray: a delete of what the phone keeps that was picked as an unrelated act (every
 * notification cleared, a new chat, the last caller phoned, a to-do deleted), and requests for
 * those acts themselves: the first must say it cannot, the second must go through.
 * Made up for this bench, in its own wording; none of these requests is in a prompt or a unit
 * test. By name only (bench=setfill); not part of the counted benches.
 */
import { fillCall } from '@/engine/fill-call';

import { settledSetting, strayDelete } from '@/engine/setting-fill-logic';

import { GONE_HELD, MOVED_HELD, STRAY_HELD } from './access-cases';
import { frac, Replay } from './replay';
import { type Args, EVERYTHING, type Group, type Lang, SETFILL_CASES } from './setfill-cases';

test('setfill', async () => {
  const rp = new Replay();
  const now = new Date(2026, 10, 28, 10, 0);
  const rows: {
    id: string;
    group: Group;
    lang: Lang;
    q: string;
    ok: boolean;
    everything: boolean;
    passes: number;
    args: Args;
    error?: string;
  }[] = [];
  let i = 0;
  for (const [group, lang, q, right] of SETFILL_CASES) {
    const id = `${group}-${lang}-${i++}`;
    const model = rp.ask(id);
    const g = await fillCall(q, 'app_setting', {
      ask: (p, system, max) => model(p, system, max),
      now,
    }).catch(() => null);
    const args = g?.tool === 'app_setting' && !g.error ? g.args : {};
    rows.push({
      id,
      group,
      lang,
      q,
      ok: right(args),
      everything: EVERYTHING(args),
      passes: rp.calls(id),
      args: g?.args ?? {},
      ...(g?.error || g?.tool !== 'app_setting' ? { error: g?.error ?? `tool ${g?.tool}` } : {}),
    });
  }
  const stray: { q: string; ok: boolean; own: boolean; moved: boolean; log: string }[] = [];
  for (const [n, [holder, tool, lang, q]] of [...STRAY_HELD, ...MOVED_HELD].entries()) {
    const moved = n >= STRAY_HELD.length;
    const model = rp.ask(`stray-${n}`);
    const args = tool === 'missed' ? { do: 'clear' } : tool === 'todo_list' ? { do: 'delete' } : {};
    const said = await strayDelete(q, tool, args, (p, system, max) => model(p, system, max), moved);
    const kind = said ? String(said.value).replace('elsewhere:', '') : 'own';
    const ok = kind === holder;
    stray.push({
      q,
      ok,
      own: holder === 'own',
      moved,
      log: `stray ${lang} ${tool}: ${ok ? 'right' : 'wrong'} ${holder} -> ${kind}`,
    });
  }
  // Filled as a switch turned off, one that gives access and one that does not.
  const gone: { kind: string; got: string; log: string }[] = [];
  for (const [n, [kind, lang, q]] of GONE_HELD.entries())
    for (const setting of ['calls_log', 'vibrate']) {
      const model = rp.ask(`gone-${n}-${setting}`);
      const a = await settledSetting(q, { setting, do: 'off' }, (p, s, max) => model(p, s, max));
      const got = a.do === 'off' ? 'off' : a.do === undefined ? 'asked' : 'not off';
      gone.push({ kind, got, log: `gone ${kind} ${lang} ${setting}: ${got}` });
    }
  const gonePart = (kind: string, got: string) => {
    const rs = gone.filter((r) => r.kind === kind);
    return frac(rs.filter((r) => r.got === got).length, rs.length);
  };
  const strayPart = (own: boolean, moved: boolean) => {
    const rs = stray.filter((r) => r.moved === moved && r.own === own);
    return frac(rs.filter((r) => r.ok).length, rs.length);
  };
  const of = (g: Group) => rows.filter((r) => r.group === g);
  const byLang = (g: Group) =>
    [...new Set(of(g).map((r) => r.lang))]
      .map((l) => {
        const rs = of(g).filter((r) => r.lang === l);
        return `${l} ${rs.filter((r) => r.ok).length}/${rs.length}`;
      })
      .join(', ');
  const part = (g: Group) => `${g} ${frac(of(g).filter((r) => r.ok).length, of(g).length)}`;
  rp.finish(() => ({
    line:
      `setfill: ${(['delete-span', 'delete-all', 'switch', 'named'] as Group[]).map(part).join('; ')}; ` +
      `a stretch of time came out as everything ${of('delete-span').filter((r) => r.everything).length} of ${of('delete-span').length} times; ` +
      `a delete that ended at an unrelated act caught ${strayPart(false, false)}, such an act asked for kept ${strayPart(true, false)}; ` +
      `one moved to help caught ${strayPart(false, true)}, a question for help kept ${strayPart(true, true)}; ` +
      `a delete filled as a switch off turned it off ${gonePart('gone', 'off')}, a request to stop did ${gonePart('stop', 'off')} (asked ${gonePart('stop', 'asked')})`,
    result: {
      wrong: rows.filter((r) => !r.ok),
      byLanguage: Object.fromEntries(
        (['delete-span', 'delete-all', 'switch', 'named'] as Group[]).map((g) => [g, byLang(g)]),
      ),
      log: [
        ...stray.map((r) => r.log),
        ...gone.map((r) => r.log),
        ...(['delete-span', 'delete-all', 'switch', 'named'] as Group[]).map(
          (g) => `by language, ${g}: ${byLang(g)}`,
        ),
        ...rows.map(
          (r) =>
            `case ${r.id}: ${r.ok ? 'right' : 'wrong'} ${JSON.stringify(r.args)} (${r.passes} passes)`,
        ),
      ],
      rows,
    },
  }));
});
