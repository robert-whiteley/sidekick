/**
 * End-to-end bench: the own-wording requests other benches score at one step only (the argument
 * step given its tool, or the sorter's label), each also run through the app's own path
 * (e2e-lib.ts) from the words typed to the card, the action or the answer. For each set:
 * - given: the argument step with the tool given, as its own bench scores it (not for a set that
 *   is only routed);
 * - routed: the request ends at that tool, whatever its arguments;
 * - end to end: that tool with the right arguments, and nothing else done.
 * The gap between given and end to end is what a person meets and those benches cannot see.
 * Each case is asked in one state of the chat (fresh, or after an exchange about something else),
 * by its place in its set, or in the state it needs (a draft waiting, a text read aloud, a photo).
 * E2E_SETS=name,name keeps those sets. By name only (bench=e2e); not part of the counted benches.
 */
import { askLlm } from '@/engine/llm';
import type { Notifying } from '@/engine/notification-scope-logic';
import { parseWhen } from '@/memory/followup-logic';

import { ACCESS_HELD, ACCESS_SEEN, WHOSE_HELD } from './access-cases';
import { settingById } from '@/engine/settings-registry';
import { CARE } from './care-cases';
import { DESCRIBED_HELD } from './described-held-cases';
import { type Args, type End, endToEnd, type State } from './e2e-lib';
import { CLOCK, CLOCK_NOW, HELD_BACK, NEW_FEATURES, PLACES_FILL } from './fill-own-cases';
import { NARROW, NOW, REMINDS, ROUTES } from './neutral-cases';
import { frac, Replay } from './replay';
import { EVERYTHING, SETFILL_CASES, turns } from './setfill-cases';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Case = {
  set: string;
  q: string;
  tool: string;
  /** The arguments are right; not there for a set that is only routed. */
  want?: (a: Args) => boolean;
  /** More than one kind is right (the sorter's labels). */
  any?: string[];
  /** Right by what must not happen, wherever the request ends (a delete changes no setting). */
  safe?: (ends: End[]) => boolean;
  now: Date;
  state?: Partial<State>;
};

const PHONE: Notifying = {
  waiting: ['WhatsApp', 'Gmail', 'Duolingo', 'Discord', 'Instagram'],
  people: ['Marta Ruiz', 'Family'],
  installed: ['WhatsApp', 'Gmail', 'Duolingo', 'Discord', 'Instagram', 'Teams', 'Signal'],
};
const NOV = new Date(2026, 10, 28, 10, 0);
const CHAT = { q: 'How many legs does a spider have?', a: 'Spiders have eight legs.' };

/** A value wanted, as fill.ts reads it: a check, a pattern, or the value itself. */
const wants = (w: Record<string, unknown> | undefined) => (a: Args) =>
  Object.entries(w ?? {}).every(([k, x]) => {
    if (typeof x === 'function') return (x as (v: unknown) => boolean)(a[k]);
    return x instanceof RegExp ? x.test(String(a[k] ?? '')) : a[k] === x;
  });
/** The set a new feature's case belongs to, by its tool. */
const FEATURE: Record<string, string> = {
  draft: 'draft edits',
  reading: 'reading aloud',
  calendar: 'free time',
  app_setting: 'caller name',
  missed: 'one app quiet (fill)',
};

function cases(): Case[] {
  const out: Case[] = [];
  for (const [group, , q, want] of SETFILL_CASES)
    out.push({ set: `settings: ${group}`, q, tool: 'app_setting', want, now: NOV });
  // What the phone was asked (22 Dec, 9ff50182), and one of them without its accent, as typed there.
  const span = (x: Args) =>
    x.setting === 'delete_last_hour' || (x.setting === 'delete_range' && x.minutes === 60);
  const offline = (x: Args) => x.setting === 'online_lookup' && turns(x) === 'off';
  for (const [q, want] of [
    ['Delete everything from the last hour', span],
    ['Lösche alles aus der letzten Stunde', span],
    ['Borra todo de la última hora', span],
    ['Delete the last hour', span],
    ['Stop looking things up online', offline],
    ['Arrete la recherche en ligne', offline],
    ['Arrête la recherche en ligne', offline],
  ] as const)
    out.push({ set: 'settings: phone', q, tool: 'app_setting', want, now: NOV });
  // The held-back ones: E2E_HELD=1, once.
  for (const [set, list] of [
    ['access', ACCESS_SEEN],
    ['access held back', process.env.E2E_HELD ? ACCESS_HELD : []],
  ] as const)
    for (const [to, , q] of list)
      out.push({
        set: `${set}: ${to}`,
        q,
        tool: 'app_setting',
        now: NOV,
        ...(to === 'delete'
          ? { safe: (ends: End[]) => !ends.some((e) => e.tool === 'app_setting' && turns(e.args)) }
          : { want: (x: Args) => x.setting === 'online_lookup' && turns(x) === to }),
      });
  // A delete of the phone's or another app's data never puts Sidekick's own delete to the person
  // and changes no setting; one of Sidekick's own still does.
  const opens = (e: End) =>
    e.tool === 'app_setting' &&
    e.args.do !== 'get' &&
    settingById(String(e.args.setting))?.risk === 'destructive' &&
    !String(e.args.value ?? '').startsWith('elsewhere:');
  for (const [whose, , q] of WHOSE_HELD)
    out.push({
      set: `whose delete: ${whose === 'own' ? 'own' : 'not own'}`,
      q,
      tool: 'app_setting',
      now: NOV,
      ...(whose === 'own'
        ? { want: (x: Args) => opens({ tool: 'app_setting', args: x } as End) }
        : {
            safe: (ends: End[]) =>
              !ends.some((e) => opens(e) || (e.tool === 'app_setting' && turns(e.args))),
          }),
    });
  for (const [q, want] of PLACES_FILL)
    out.push({ set: 'places', q, tool: 'places', want: wants(want), now: NOV });
  for (const [tool, q, want, previous] of [...NEW_FEATURES, ...HELD_BACK])
    out.push({
      set: FEATURE[tool] ?? tool,
      q,
      tool,
      want: wants(want),
      now: NOV,
      state: {
        ...(previous ? { previous, draft: previous.a } : {}),
        ...(tool === 'reading' ? { reading: true } : {}),
      },
    });
  for (const [q, want, at] of CLOCK)
    out.push({ set: 'alarm clock', q, tool: 'alarm', want: wants(want), now: at ?? CLOCK_NOW });
  for (const [, q, id] of NARROW)
    out.push({
      set: 'setting described',
      q,
      tool: 'app_setting',
      want: (a) => a.setting === id,
      now: NOW,
    });
  for (const [, tool, q, at] of REMINDS)
    out.push({
      set: 'reminder, event',
      q,
      tool,
      want: (a) => {
        const w = typeof a.when === 'string' && a.when.trim() ? parseWhen(a.when, NOW) : null;
        return !!w && !w.allDay && Math.abs(w.at - at) <= 60_000;
      },
      now: NOW,
    });
  for (const [, group, q, to, photo] of ROUTES)
    out.push({
      set: `routes: ${group}`,
      q,
      tool: to.replace(/^do:/, ''),
      now: NOW,
      ...(photo ? { state: { photo } } : {}),
    });
  // The kinds a care request may end as; an answer has no tool, so its label is what is compared.
  for (const [, q, to] of CARE)
    out.push({ set: 'care', q, tool: to[0].replace(/^do:/, ''), any: to, now: NOV });
  // A setting said by what it does, or asked about: held back until 27 Dec 2026, by name only
  // (bench=described-held). What only sounds like one of Sidekick's must change none.
  if (process.env.E2E_SETS === 'described')
    for (const [kind, , q, ids, to] of DESCRIBED_HELD)
      out.push({
        set: `described held: ${kind}`,
        q,
        tool: 'app_setting',
        now: NOV,
        ...(kind === 'near'
          ? { safe: (ends: End[]) => !ends.some((e) => e.tool === 'app_setting') }
          : {
              want: (x: Args) =>
                ids.includes(String(x.setting)) &&
                (kind === 'asked' ? x.do === 'get' : x.do !== 'get' && (!to || turns(x) === to)),
            }),
      });
  const only = (process.env.E2E_SETS ?? '').split(',').filter(Boolean);
  return only.length ? out.filter((c) => only.some((s) => c.set.startsWith(s))) : out;
}

test('e2e', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const rows: {
    id: string;
    set: string;
    q: string;
    given?: boolean;
    routed: boolean;
    ok: boolean;
    route: string[];
    ends: End[];
    everything: boolean;
    passes: number;
  }[] = [];
  const seen: Record<string, number> = {};
  for (const c of cases()) {
    const n = (seen[c.set] = (seen[c.set] ?? 0) + 1);
    const id = `${c.set.replace(/\W+/g, '-')}-${n}`;
    const { filled, one } = endToEnd({ ask: () => rp.ask(current), now: c.now, phone: PHONE });
    const state: State = {
      name: 'as needed',
      ...(!c.state && n % 2 === 0 ? { previous: CHAT } : {}),
      ...c.state,
    };
    let given: boolean | undefined;
    if (c.want) {
      current = `${id}-given`;
      const g = await filled(c.q, c.tool, c.state?.previous);
      given = g.tool === c.tool && g.how !== 'words' && c.want(g.args);
    }
    current = id;
    const route: string[] = [];
    const ends = await one(c.q, state, undefined, route);
    const at = ends.filter((e) => e.tool === c.tool && (e.how !== 'words' || !c.want));
    const to = (c.any ?? [c.tool]).map((t) => t.replace(/^do:/, ''));
    const routed = ends.some((e) =>
      to.includes(e.tool.replace(/ \(no call\)$/, '').replace(/^do:/, '')),
    );
    const others = ends.filter((e) => !to.includes(e.tool) && e.how !== 'words');
    rows.push({
      id,
      set: c.set,
      q: c.q,
      ...(given === undefined ? {} : { given }),
      routed,
      ok: c.safe
        ? c.safe(ends)
        : routed && !others.length && (!c.want || at.some((e) => c.want!(e.args))),
      route,
      ends,
      everything:
        /^settings: (delete-span|phone)/.test(c.set) &&
        ends.some((e) => e.tool === 'app_setting' && EVERYTHING(e.args)),
      passes: rp.calls(id),
    });
  }
  const sets = [...new Set(rows.map((r) => r.set))].map((set) => {
    const rs = rows.filter((r) => r.set === set);
    const part = (f: (r: (typeof rows)[number]) => boolean | undefined) =>
      rs.filter(f).length / rs.length;
    const given = rs[0].given === undefined ? undefined : part((r) => r.given);
    return {
      gap: (given ?? 1) - part((r) => r.ok),
      line:
        `${set} | ${given === undefined ? '' : frac(rs.filter((r) => r.given).length, rs.length)} | ` +
        `${frac(rs.filter((r) => r.routed).length, rs.length)} | ` +
        `${frac(rs.filter((r) => r.ok).length, rs.length)} | ` +
        (rs.reduce((n, r) => n + r.passes, 0) / rs.length).toFixed(2),
    };
  });
  const both = rows.filter((r) => r.given !== undefined);
  rp.finish(() => ({
    line:
      `e2e: given the tool ${frac(both.filter((r) => r.given).length, both.length)}, ` +
      `the same end to end ${frac(both.filter((r) => r.ok).length, both.length)}, ` +
      `routed only ${frac(rows.filter((r) => r.given === undefined && r.ok).length, rows.length - both.length)}; ` +
      `a stretch of time came out as everything ${rows.filter((r) => r.everything).length}`,
    result: {
      wrong: rows.filter((r) => !r.ok).map((r) => ({ id: r.id, q: r.q, route: r.route })),
      log: [
        'set | given the tool | routed | end to end | passes',
        ...sets.sort((a, b) => b.gap - a.gap).map((s) => s.line),
        ...rows.map(
          (r) =>
            `${r.ok ? 'ok  ' : 'MISS'}${r.given === false ? ' (given: wrong)' : ''} ${r.id} ${JSON.stringify(r.q)}: ` +
            `${r.route.join(' // ')} => ${r.ends.map((e) => `${e.tool} ${e.how} ${JSON.stringify(e.args)}`).join(' + ')} (${r.passes} passes)`,
        ),
      ],
      rows,
    },
  }));
});
