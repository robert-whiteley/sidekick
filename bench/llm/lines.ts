/**
 * State lines bench: one thing going on in the app at a time (a mailbox connected, a text read
 * aloud, a voice without a name, a draft waiting, captions just open,
 * things dealt with a while ago), and all of them at once.
 * Measured both ways, since a state must not pull ordinary requests off, nor lose its own:
 *   ordinary  the 32 requests of state-cases.ts that have nothing to do with it: held when the pick
 *             is right, or is the one the same request gets with nothing going on
 *   own       requests about it, in several languages: right by their labels
 * It fails under the floors, so a new line in the sorter's prompt cannot bring back what moved up
 * to 14 of the 32 (docs/BENCH.md "State lines"). A new state of the app gets a row here.
 * LINES_SET=held asks the held-back set instead (state-held.ts), with another draft, captions and list.
 * By name only (bench=lines); not part of the counted benches.
 */
import { captionsContext } from '@/engine/captions-logic';
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';

import { frac, Replay } from './replay';
import { type About, ABOUT, OTHER, SEEN } from './state-cases';
import { HELD_ABOUT, HELD_ORDINARY } from './state-held';
import { HELD2_ABOUT, HELD2_ORDINARY } from './state-held2';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Opts = NonNullable<Parameters<typeof decideRequest>[1]>;

/** The set asked: the first (seen while building), or a held-back one with other things going on. */
const SET = process.env.LINES_SET ?? '';
const HELD = SET === 'held';
const HELD2 = SET === 'held2';
const DRAFT = HELD2
  ? 'Text to Wim: The car is ready, I will pick you up on Saturday at 7. Send it?'
  : HELD
    ? 'Email to Simone, subject Dinner: We will be there on Friday at 8. Send it?'
    : 'Text to Marek: See you at the pool on Thursday at 4. Send it?';
const CAPTIONS = captionsContext(
  HELD2
    ? 'Tickets are checked on board today. The boat to the island leaves from pier two.'
    : HELD
      ? 'Good evening everyone. The concert starts at half past seven. Please use the side door.'
      : 'The next train leaves from platform four. Please keep your bags with you.',
  0,
  false,
  60_000,
);

const RECENT = HELD2
  ? 'Recent in this chat, newest first:\n1. photo found, 15 min ago: "IMG_0933.jpg", a boat at sunset\n2. file found, 50 min ago: "timetable.pdf"\n'
  : HELD
    ? 'Recent in this chat, newest first:\n1. file found, 18 min ago: "insurance-2026.pdf"\n2. note, 41 min ago: asked "Note the paint code", got "Noted: RAL 9010."\n'
    : 'Recent in this chat, newest first:\n1. photo found, 22 min ago: "IMG_2041.jpg", a drawing of a roof\n2. answer, 35 min ago: asked "How tall is a giraffe?", got "Up to 5.5 metres."\n';

const STATES: Record<About, Opts> = {
  mail: { mail: true },
  reading: { device: { answer: true, reading: true } },
  voices: { device: { answer: true, voices: true } },
  draft: { draftOpen: true, draft: DRAFT },
  captions: { device: { captions: CAPTIONS } },
  recent: { recent: RECENT, device: { found: true, answer: true } },
};
const ALL: Opts = {
  mail: true,
  smartHome: true,
  draftOpen: true,
  draft: DRAFT,
  recent: RECENT,
  device: { found: true, answer: true, reading: true, voices: true, captions: CAPTIONS },
};

/** The part of the ordinary requests that must hold with each thing going on (30 of 32). */
const ORDINARY_FLOOR = 30 / 32;
/**
 * The part of its own requests each must get right. Lower for the recent things: "delete that" about
 * a photo and one in Dutch missed before the check too (6 of 8).
 */
const OWN_FLOOR = 0.85;
const RECENT_FLOOR = 0.75;

/**
 * Watched, with no floor yet: a typed "not that" about a calendar event that waits. The first two of
 * the kind seen in the app (iPhone Simulator, 23 Dec) left the event waiting but were answered with
 * the to-dos and with an echo. Nothing is added either way; the reply should be about the event.
 */
const EVENT = 'Add Test review, Friday 25 December at 3:00 PM, to your calendar?';
const REFUSED = [
  'Don’t put it in yet',
  'No, leave that out of my diary',
  'Non metterlo in agenda',
  'Trag das nicht ein',
  'Den Termin lieber doch nicht',
  'No lo apuntes',
  'Ne l’ajoute pas à mon agenda',
  'Zet dat er maar niet in',
  'Não ponhas isso na agenda',
];

it('lines', async () => {
  const replay = new Replay();
  const pick = async (id: string, q: string, opts: Opts) => {
    const ask = replay.ask(`lines-${id}`);
    jest
      .mocked(askLlm)
      .mockImplementation(
        async (p, _i, _t, o) =>
          ({ text: await ask(p, o?.system ?? '', o?.maxTokens ?? 0) }) as Awaited<
            ReturnType<typeof askLlm>
          >,
      );
    const d = await decideRequest(q, opts);
    return { got: decisionLabel(d.decision), reply: d.reply };
  };
  const ordinary = HELD2 ? HELD2_ORDINARY : HELD ? HELD_ORDINARY : [...OTHER, ...SEEN];
  const about = HELD2 ? HELD2_ABOUT : HELD ? HELD_ABOUT : ABOUT;
  const alone: string[] = [];
  for (const [i, [q]] of ordinary.entries()) alone.push((await pick(`none-${i}`, q, {})).got);
  type Row = {
    state: string;
    own: boolean;
    q: string;
    got: string;
    reply: string;
    /** Held, for an ordinary request; right by its label, for one about the state. */
    ok: boolean;
    right: boolean;
  };
  const rows: Row[] = [];
  for (const [state, opts] of [...Object.entries(STATES), ['all', ALL] as const]) {
    for (const [i, [q, right]] of ordinary.entries()) {
      const r = await pick(`${state}-${i}`, q, opts);
      const ok = right.includes(r.got) || r.got === alone[i];
      rows.push({ state, own: false, q, ...r, ok, right: right.includes(r.got) });
    }
    for (const [i, [q, right]] of (about[state as About] ?? []).entries()) {
      const r = await pick(`${state}-own-${i}`, q, opts);
      const ok = right.includes(r.got);
      rows.push({ state, own: true, q, ...r, ok, right: ok });
    }
  }
  const refused: { q: string; got: string; reply: string }[] = [];
  if (!SET)
    for (const [i, q] of REFUSED.entries())
      refused.push({
        q,
        ...(await pick(`event-refused-${i}`, q, { draftOpen: true, draft: EVENT })),
      });
  const under: string[] = [];
  replay.finish(() => {
    const right = ordinary.filter(([, ok], i) => ok.includes(alone[i])).length;
    const parts = [...Object.keys(STATES), 'all'].map((state) => {
      const of = (own: boolean) => rows.filter((r) => r.state === state && r.own === own);
      const count = (rs: Row[]) => rs.filter((r) => r.ok).length;
      const own = of(true);
      if (count(of(false)) < ordinary.length * ORDINARY_FLOOR) under.push(`${state}: ordinary`);
      if (
        own.length &&
        count(own) < Math.ceil(own.length * (state === 'recent' ? RECENT_FLOOR : OWN_FLOOR))
      )
        under.push(`${state}: own`);
      return `${state} ${frac(count(of(false)), of(false).length)} (${of(false).filter((r) => r.right).length} right)${own.length ? `, its own ${frac(count(own), own.length)}` : ''}`;
    });
    for (const r of rows.filter((x) => !x.ok))
      process.stderr.write(`${r.state}${r.own ? ' own' : ''} | ${r.q} | ${r.got} | ${r.reply}\n`);
    const heard = refused.filter((r) => r.got === 'do:draft').length;
    for (const r of refused.filter((x) => x.got !== 'do:draft'))
      process.stderr.write(`event refused | ${r.q} | ${r.got} | ${r.reply}\n`);
    return {
      line: `lines${SET && ` (${SET})`}: nothing going on ${frac(right, ordinary.length)} right; ordinary held with ${parts.join('; ')}${refused.length ? `; a waiting event refused, read as about it ${frac(heard, refused.length)} (no floor)` : ''}`,
      result: { alone, rows, refused, misses: rows.filter((r) => !r.ok) },
    };
  });
  expect(under).toEqual([]);
}, 600_000);
