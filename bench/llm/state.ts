/**
 * State bench: the same requests in the states a phone in use is in, which the counted benches
 * mostly lack (Pixel 5, 22 Dec: requests the benches sort right went to the camera, because the
 * sorter was told for two hours after a photo that the live camera was on). Each request is sorted
 *   fresh    nothing before it
 *   picture  after an exchange about a photo that is still kept, about something else
 *   chat     after an unrelated exchange, with a photo in the list of recent things
 *   used     most of what an app in use can have at once (DeviceState): a file found, an answer, a
 *            text read aloud, captions heard lately, recent things, a mailbox and a smart home.
 *            Not an unnamed voice too: with all of them no request fits beside the kept prompt
 *   screen   with the phone's screen readable (the accessibility service, builds that have it)
 * and scored two ways: sent to the camera's tools though nothing seen is asked about (must be 0:
 * those tools open a picture from before), and the camera's own requests kept. "same" counts the
 * requests that go where the fresh one went. Made up for this bench; none is in a prompt.
 * By name only (bench=state); not part of the counted benches.
 */
import { captionsContext } from '@/engine/captions-logic';
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { KEPT_SIGHT_TOOLS } from '@/engine/look-gate-logic';

import { frac, Replay } from './replay';
import { OTHER, SEEN } from './state-cases';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Opts = NonNullable<Parameters<typeof decideRequest>[1]>;

const PICTURE = {
  q: 'What is in this photo?',
  a: 'A wooden desk with a keyboard and a blue mug on it.',
};
const RECENT =
  'Recent in this chat, newest first:\n1. answer, 2 min ago: asked "How tall is a giraffe?", got "Up to 5.5 metres."\n2. picture looked at, 14 min ago: asked "What is in this photo?", got "A wooden desk with a keyboard"\n';

const STATES: Record<string, Opts> = {
  fresh: {},
  picture: { previous: PICTURE, device: { answer: true, pictureChat: true } },
  chat: {
    previous: { q: 'How tall is a giraffe?', a: 'Up to 5.5 metres.' },
    recent: RECENT,
    device: { answer: true },
  },
  used: {
    previous: { q: 'How tall is a giraffe?', a: 'Up to 5.5 metres.' },
    recent: RECENT,
    offline: true,
    mail: true,
    smartHome: true,
    device: {
      found: true,
      answer: true,
      reading: true,
      cameraOn: false,
      pictureChat: false,
      captions: captionsContext('The next train leaves from platform four.', 0, false, 60_000),
    },
  },
  screen: { device: { answer: true, screen: true } },
};

const camera = (label: string) => KEPT_SIGHT_TOOLS.has(label.replace(/^do:/, ''));

it('state', async () => {
  const replay = new Replay();
  const rows: {
    q: string;
    seen: boolean;
    state: string;
    got: string;
    reply: string;
  }[] = [];
  for (const [seen, list] of [
    [false, OTHER],
    [true, SEEN],
  ] as const)
    for (const [i, [q]] of list.entries())
      for (const [state, opts] of Object.entries(STATES)) {
        const id = `state-${seen ? 'seen' : 'other'}-${i}-${state}`;
        const ask = replay.ask(id);
        (askLlm as jest.Mock).mockImplementation(
          async (p: string, _i: null, _t: unknown, o: { system: string; maxTokens: number }) => ({
            text: await ask(p, o.system, o.maxTokens),
          }),
        );
        const d = await decideRequest(q, opts);
        rows.push({ q, seen, state, got: decisionLabel(d.decision), reply: d.reply });
      }
  replay.finish(() => {
    const parts = Object.keys(STATES).map((state) => {
      const here = rows.filter((r) => r.state === state);
      const other = here.filter((r) => !r.seen);
      const seen = here.filter((r) => r.seen);
      const fresh = (q: string) => rows.find((r) => r.q === q && r.state === 'fresh')!.got;
      return `${state}: camera wrongly ${frac(other.filter((r) => camera(r.got)).length, other.length)}, camera kept ${frac(seen.filter((r) => camera(r.got)).length, seen.length)}, same ${frac(here.filter((r) => r.got === fresh(r.q)).length, here.length)}`;
    });
    for (const r of rows) process.stderr.write(`${r.state} | ${r.q} | ${r.got} | ${r.reply}\n`);
    return { line: `state ${parts.join('; ')}`, result: { rows, misses: rows.filter((r) => !r.seen === camera(r.got)) } }; // prettier-ignore
  });
}, 600_000);
