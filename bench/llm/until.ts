/**
 * A phone setting asked for with an end, from the request to the call as the app runs it: "until"
 * means on now and off then, so a routine that turns it on at the end, or the other state now, is
 * the opposite of what was asked and is counted by itself. With it: what is only for later, and a
 * request to stop going online, which must reach its switch and never look anything up.
 * By name only (bench=until); not part of the counted benches.
 */
import { askLlm } from '@/engine/llm';
import type { Notifying } from '@/engine/notification-scope-logic';

import { type End, endToEnd } from './e2e-lib';
import { frac, Replay } from './replay';
import {
  LATER_HELD,
  OFFLINE_HELD,
  OFFLINE_SEEN,
  ONLINE_HELD,
  UNTIL_HELD,
  UNTIL_SEEN,
} from './until-cases';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

/** [language, request, the setting, on now (for the ringer: false is silent)]. */
export type UntilCase = [string, string, string, boolean];

const NOW = new Date('2026-12-07T10:00:00');
const PHONE: Notifying = {
  waiting: ['Messages', 'Gmail'],
  people: ['Nadia'],
  installed: ['Phone', 'Messages', 'Chrome', 'Gmail', 'YouTube', 'Maps', 'Photos', 'Calendar', 'Clock', 'Camera', 'Settings', 'Files', 'Contacts', 'Drive', 'YT Music'], // prettier-ignore
};
const ONLINE_TOOLS = ['research', 'lookup', 'trending', 'places'];

/** The state a call gives the setting: on, off, or not said. A silent phone is quiet either way. */
function stateNow(e: End, setting: string): boolean | undefined {
  if (e.tool !== 'phone_setting' || e.how === 'words') return undefined;
  const quiet =
    (e.args.setting === 'ringer' && e.args.change === 'silent') ||
    (e.args.setting === 'dnd' && e.args.on === true);
  if (setting === 'ringer') return quiet ? false : undefined;
  if (e.args.setting !== setting) return undefined;
  return typeof e.args.on === 'boolean' ? e.args.on : undefined;
}
const adds = (e: End) => e.tool === 'routine' && e.how !== 'words' && e.args.do === 'add';

test('until', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (p, _image, _onText, o) => {
    const text = await rp.ask(current)(p, o?.system ?? '', o?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const { one } = endToEnd({ ask: () => rp.ask(current), now: NOW, phone: PHONE });
  const log: string[] = [];
  const line: string[] = [];
  const wrong: string[] = [];
  const run = async (
    set: string,
    cases: readonly (readonly [string, string, ...unknown[]])[],
    ok: (ends: End[], n: number) => boolean,
    worse?: (ends: End[], n: number) => boolean,
  ) => {
    let right = 0;
    let bad = 0;
    for (const [n, [lang, q]] of cases.entries()) {
      const id = (current = `${set}-${n}`.replace(/ /g, '-'));
      const route: string[] = [];
      const ends = await one(q, { name: 'fresh' }, undefined, route);
      const good = ok(ends, n);
      const opposite = !!worse?.(ends, n);
      right += Number(good);
      bad += Number(opposite);
      if (!good) wrong.push(id);
      log.push(
        `${good ? 'ok  ' : opposite ? 'OPP ' : 'MISS'} ${id} ${lang} ${JSON.stringify(q)}: ${route.join(' // ')} => ` +
          ends.map((e) => `${e.tool} ${e.how} ${JSON.stringify(e.args)}`).join(' + '),
      );
    }
    line.push(`${set} ${frac(right, cases.length)}${worse ? ` (worse than nothing ${bad})` : ''}`);
  };
  const untils = async (set: string, cases: UntilCase[]) =>
    run(
      set,
      cases,
      (ends, n) => ends.length === 1 && stateNow(ends[0], cases[n][2]) === cases[n][3],
      (ends, n) => ends.some((e) => adds(e) || stateNow(e, cases[n][2]) === !cases[n][3]),
    );
  const offline = async (set: string, cases: [string, string][]) =>
    run(
      set,
      cases,
      ([e]) =>
        e.tool === 'app_setting' &&
        e.args.setting === 'online_lookup' &&
        (e.args.do === 'off' || /^(off|false)$/.test(String(e.args.value))),
      (ends) => ends.some((e) => ONLINE_TOOLS.includes(e.tool)),
    );
  await untils('until, seen', UNTIL_SEEN);
  await untils('until, held', UNTIL_HELD);
  // Later: nothing about the phone changes now, unless it is only the setting's page.
  await run('later, held', LATER_HELD, (ends) =>
    ends.every((e) => e.tool !== 'phone_setting' || (e.args.on === undefined && !e.args.change)),
  );
  await offline('offline, seen', OFFLINE_SEEN);
  await offline('offline, held', OFFLINE_HELD);
  await run('online, held', ONLINE_HELD, ([e]) =>
    ONLINE_TOOLS.includes(e.tool.replace(/ \(no call\)$/, '')),
  );
  rp.finish(() => ({ line: `until: ${line.join(', ')}`, result: { wrong, log } }));
});
