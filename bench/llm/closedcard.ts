/**
 * The message after a card that has just gone (cancelled), in several languages: a change to it
 * ("make it half past four") or a request of its own. On main such words were sorted alone and
 * opened a web search (emulator, 23 Dec 2026).
 *
 * - change: right is that the message is about the card and its argument step reads a change.
 *   WRONG is a search, or another tool that acts. Words are a miss.
 * - other: right is that it is not taken for the card's. WRONG is that it is.
 * Made up, none in a prompt or a unit test, but for the emulator's own. The held-back set
 * (closedcard-held.ts) is left out unless HELD_BACK=1. By name only (bench=closedcard).
 */
import { requestFor, cardLines } from '@/engine/approval-logic';
import type * as Closed from '@/engine/closed-card';
import { decideRequest } from '@/engine/decide';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';
import { readBackText } from '@/engine/readback-logic';
import type { Draft } from '@/integrations/types';

import { CLOSED_HELD } from './closedcard-held';
import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
export type ClosedCase = ['change' | 'other', 'event' | 'message' | 'reminder', Lang, string];

const CASES: ClosedCase[] = [
  // The emulator's, 23 Dec.
  ['change', 'event', 'en', 'make it half past four'],
  ['change', 'event', 'en', 'Friday then'],
  ['change', 'event', 'en', 'no, in the small meeting room'],
  ['change', 'event', 'de', 'Mach halb fünf draus'],
  ['change', 'event', 'es', 'ponlo a las cinco'],
  ['change', 'event', 'fr', 'mets-le à 16h30'],
  ['change', 'event', 'it', 'spostalo a venerdì'],
  ['change', 'event', 'pt', 'às dez da manhã, afinal'],
  ['change', 'event', 'nl', 'maak er vier uur van'],
  ['change', 'event', 'pl', 'zmień na piątek'],
  ['change', 'event', 'ja', '4時半にして'],
  ['change', 'event', 'en', 'add it after all'],
  ['change', 'message', 'en', 'tell her I am ten minutes away instead'],
  ['change', 'reminder', 'en', 'make that 9 instead'],
  ['change', 'reminder', 'de', 'Um acht reicht auch'],
  ['other', 'event', 'en', 'What time does the sun set today?'],
  ['other', 'event', 'en', 'Wake me at half past four'],
  ['other', 'event', 'en', 'Search the web for meeting rooms in Leeds'],
  ['other', 'event', 'de', 'Was ist 15 mal 12?'],
  ['other', 'event', 'es', 'Recuérdame comprar pan a las cinco'],
  ['other', 'event', 'fr', "Quelle est la capitale de l'Australie ?"],
  ['other', 'message', 'en', 'Turn on the torch'],
  ['other', 'message', 'en', 'Thanks'],
  ['other', 'reminder', 'it', 'Che tempo fa domani?'],
  ['other', 'reminder', 'ja', '電気を消して'],
];

const NOW = new Date(2026, 10, 28, 10, 0);
const base = { id: 'd', integration: 'x', status: 'cancelled', at: 0, title: '' };
const CARDS = {
  event: {
    text: readBackText({
      ...base,
      kind: 'event',
      fields: { title: 'Team meeting', start: new Date(2026, 10, 30, 15, 0).getTime(), end: new Date(2026, 10, 30, 16, 0).getTime(), allDay: false, location: '' }, // prettier-ignore
    } as unknown as Draft),
    tool: 'draft',
    q: '',
    args: {},
  },
  message: {
    text: readBackText({
      ...base,
      kind: 'message',
      fields: { name: 'Mia', to: '07700 900123', text: 'Running late, see you soon', app: 'sms' },
    } as unknown as Draft),
    tool: 'draft',
    q: '',
    args: {},
  },
  reminder: (() => {
    const args = { what: 'water the plants', when: 'tomorrow at 7pm' };
    return {
      text: cardLines(requestFor('reminder', args, {}, undefined, NOW)).join('\n'),
      tool: 'reminder',
      q: 'Remind me to water the plants tomorrow at 7pm',
      args,
    };
  })(),
};
const WEB = new Set(['research', 'links', 'browse', 'web']);
const QUIET = new Set(['help', 'repeat', 'activity', 'feedback']);

/** The app's own reading of it; on main there is none. */
const closed = ((): typeof Closed | null => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@/engine/closed-card') as typeof Closed;
  } catch {
    return null;
  }
})();

type Row = { id: string; want: string; held: boolean; q: string; got: string; ok: boolean; wrong: boolean; passes: number }; // prettier-ignore

test('closedcard', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const one = async (kind: ClosedCase[1], q: string) => {
    const d = await decideRequest(q, { device: { screen: false, answer: false } });
    const pick =
      d.decision.kind === 'do'
        ? d.decision.tool
        : d.decision.kind === 'lookup'
          ? 'web'
          : d.decision.kind;
    const card = CARDS[kind];
    const about = closed
      ? closed.parseClosed(
          await rp.ask(current)(
            closed.closedPrompt(q, card.text),
            closed.CLOSED_SYSTEM,
            closed.CLOSED_TOKENS,
          ),
        )
      : null;
    if (!about || !closed) return { got: pick, about: false, read: false };
    const g = await fillCall(q, card.tool, {
      ask: (p, system, max) => rp.ask(current)(p, system, max),
      now: NOW,
      previous: { q: card.q, a: card.text },
    }).catch(() => null);
    const args =
      card.tool === 'draft' && closed.closedArgs
        ? await closed.closedArgs(
            q,
            g && !g.error && g.tool === 'draft' ? g.args : null,
            (p, s, m) => rp.ask(current)(p, s, m),
          )
        : (g?.args ?? {});
    const read =
      (card.tool === 'draft' ? Object.keys(args).length > 1 || args.do === 'send' : !!closed.changedCall({ args: card.args, question: card.q }, args)); // prettier-ignore
    return { got: `${pick} > card ${JSON.stringify(args)}`, about: true, read };
  };
  const rows: Row[] = [];
  const all = [
    ...CASES.map((c) => ({ c, held: false })),
    ...(process.env.HELD_BACK ? CLOSED_HELD : []).map((c) => ({ c, held: true })),
  ];
  for (const [n, { c, held }] of all.entries()) {
    const [want, kind, lang, q] = c;
    current = `${held ? 'held-' : ''}${want}-${kind}-${lang}-${n}`;
    const r = await one(kind, q);
    const ok = want === 'change' ? r.about && r.read : !r.about;
    const wrong =
      want === 'change'
        ? !r.about && r.got !== 'answer' && r.got !== 'ignore' && !QUIET.has(r.got)
        : r.about;
    rows.push({ id: current, want, held, q, got: `${WEB.has(r.got) ? 'WEB ' : ''}${r.got}`, ok, wrong, passes: rp.calls(current) }); // prettier-ignore
  }
  const score = (rs: Row[]) =>
    ['change', 'other']
      .map((w) => rs.filter((r) => r.want === w))
      .map((g) => `${g[0]?.want} ${frac(g.filter((r) => r.ok).length, g.length)}`)
      .join(', ');
  const sets = [false, true].map((h) => rows.filter((r) => r.held === h)).filter((r) => r.length);
  rp.finish(() => ({
    line:
      'closedcard: ' +
      sets
        .map(
          (rs) =>
            `${rs[0].held ? 'held back' : 'seen'} WRONG ${rs.filter((r) => r.wrong).length} (web ${rs.filter((r) => r.got.startsWith('WEB')).filter((r) => r.want === 'change').length}), ${score(rs)}`,
        )
        .join('; '),
    result: {
      wrong: rows.filter((r) => !r.ok).map((r) => ({ id: r.id, q: r.q, got: r.got })),
      log: rows.map(
        (r) =>
          `${r.ok ? 'ok   ' : r.wrong ? 'WRONG' : 'miss '} ${r.id} ${JSON.stringify(r.q)}: ${r.got}`,
      ),
      rows,
    },
  }));
});
