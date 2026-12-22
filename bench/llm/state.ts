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

/** Nothing seen is asked about: the camera's tools must not be picked. */
const OTHER: string[] = [
  'I struggle to make out the tiny letters in my apps',
  'The text in this app is far too small for my eyes',
  'Vergiss, wo ich das Fahrrad abgestellt habe',
  "Don't remember where I left the van any more",
  'Delete the parking spot you saved for me',
  'Was ist der Code für den Keller?',
  '¿Me dices la clave de la taquilla del gimnasio?',
  "What's the combination for the shed lock?",
  'My sunglasses are always smeared, how do I clean them properly?',
  'Mes lunettes se couvrent de buée en hiver, que faire ?',
  'I came out of the shops and have no idea which row the car is in',
  "We've left the car on the roof level, space 40",
  'The bathroom mirror steams up after every shower',
  'How do I get red wine out of a carpet?',
  'I get headaches from looking at the screen all day',
  'Wie bekomme ich Kratzer aus einem Display?',
  'Forget my gym locker number',
  'Which of my passwords should I change first?',
  'Mi pantalla está muy oscura cuando salgo a la calle',
  'Where can I get an eye test?',
  'How many days until the end of March?',
  'What happened while I was asleep?',
];

/** About something seen: a camera tool (or the find on the phone, or words) and never lost. */
const SEEN: string[] = [
  'Where did I put my umbrella?',
  'What was on the noticeboard I walked past?',
  'What did I photograph last?',
  'How many buses came past this morning?',
  'Was habe ich vor einer Viertelstunde gesehen?',
  '¿Qué decía el cartel de la entrada?',
  'What can you see through the camera?',
  'Look at the last picture I took and tell me the number on the door',
  'Montre-moi où j’ai posé mes clés',
  'When did I last see the red bike?',
];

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
    for (const [i, q] of list.entries())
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
