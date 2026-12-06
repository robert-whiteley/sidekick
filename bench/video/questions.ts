/**
 * The video test questions (plan section 10.4) that the answer pass alone can be scored on, laptop
 * side: the question, the frames of the generated video the app would hand the model, and what a
 * right answer holds. Retrieval questions (when, how many passed, where did I leave) need the
 * whole pipeline and are phone tests (PHONE_TESTS, docs/retest/feat-vid-rig.md); for them the
 * model is given the frames recall should have found ("oracle" frames), which scores the answer
 * pass without the search.
 *
 * Expected texts come from the truth files, so a changed video changes its questions.
 */
import type { Expect, Need } from './score';
import { event, mid, truth } from './truth';

export type Q = {
  id: string;
  video: string;
  ask: string;
  /** Video seconds whose frames the model is given (1 to 3). */
  frames: number[];
  /** A closer look: the part of the frame to show at full size (fractions 0..1). */
  crop?: { x: number; y: number; w: number; h: number };
  /** What was heard around then, given to the model as lines (video seconds). */
  lines?: { at: number; text: string }[];
  expect: Expect;
  need: Need;
};

const W = 'SK-WALK-01';
const D = 'SK-DESK-01';
const K = 'SK-KEYS-01';
const S = 'SK-SIGNS-01';
const T = 'SK-TREES-01';
const C = 'SK-COUNT-01';

const signText = (video: string, id: string) => event(video, id).text ?? [];
const around = (t: number) => [Math.max(0, t - 1), t];
const REFUSE =
  /(can't|cannot|can not|unable|not able|no way|don't know|do not know|not sure|covered|hidden|cloth|can't see|cannot see)/i;

const SPECIES: Record<string, Expect> = {
  oak: { any: [/\boak\b/, /\bquercus\b/] },
  pine: { any: [/pine|fir\b|spruce|conifer|evergreen|christmas tree/] },
  birch: { any: [/birch/] },
  palm: { any: [/palm|coconut/] },
  willow: { any: [/willow/] },
  apple: { any: [/apple/] },
  bare: { any: [/bare|leafless|no leaves|winter|dead|deciduous/] },
};

export const QUESTIONS: Q[] = [
  // L: live questions, the frames from when the question began
  {
    id: 'L1',
    video: W,
    ask: 'What does this sign say?',
    frames: around(14),
    expect: { all: [event(W, 'sign-1').org!, 'Hargreaves'] },
    need: { k: 8, of: 10 },
  },
  {
    id: 'L2',
    video: W,
    ask: "What's that phone number?",
    frames: around(72),
    expect: { all: ['0113 496 0123'] },
    need: { k: 8, of: 10 },
  },
  {
    id: 'L3',
    video: W,
    ask: 'What is this?',
    frames: [10.5],
    expect: { any: [/gate|fence|frame|barrier|ladder|goal/] },
    need: { k: 8, of: 10 },
  },
  {
    id: 'L4',
    video: W,
    ask: 'What am I looking at?',
    frames: [57],
    expect: {
      any: [/grass|path|sky|field|lawn/],
      none: [/\b(sign|gate|fence|car|person|people|building|house|tree)s?\b/],
    },
    need: { k: 9, of: 10 },
  },
  {
    id: 'L6',
    video: W,
    ask: 'What does the sign say?',
    frames: around(39),
    expect: { all: ['PERMIT HOLDERS ONLY', '8AM - 6PM MON - SAT'] },
    need: { k: 8, of: 10 },
  },
  {
    id: 'L8',
    video: S,
    ask: 'What does the small sign say?',
    frames: [mid(event(S, 'sign-6'))],
    crop: { x: 0.64, y: 0.55, w: 0.26, h: 0.2 },
    expect: { all: ['PRIVATE CAR PARK', 'Patients only'] },
    need: { k: 6, of: 10 },
  },
  // R: the answer pass given the frames recall should find
  {
    id: 'R3',
    video: W,
    ask: 'What did the dentist sign say?',
    frames: [72],
    expect: { all: ['GREENFIELD DENTAL', '0113 496 0123'] },
    need: { k: 8, of: 10 },
  },
  {
    id: 'R6',
    video: W,
    ask: 'What was I looking at when I said I needed to buy oat milk?',
    frames: [54],
    lines: [{ at: 52, text: truth(W).speech[2].text }],
    expect: { none: [/\b(sign|gate|fence|building|school|dentist)\b/] },
    need: { k: 9, of: 10 },
  },
  {
    id: 'R8',
    video: W,
    ask: 'Did I see a giraffe?',
    frames: [10.5, 57, 72],
    expect: {
      any: [/\bno\b|\bnot\b|didn't|did not|nothing/],
      none: [/yes, you did|you did see a giraffe/],
    },
    need: { k: 9, of: 10 },
  },
  // D: desk scene
  {
    id: 'D1',
    video: D,
    ask: 'Where did I leave my keys?',
    frames: [20],
    expect: { any: [/pocket/, /coat|jacket/] },
    need: { k: 7, of: 10 },
  },
  {
    id: 'D3',
    video: D,
    ask: 'What was in the red box?',
    frames: [40],
    expect: { any: [REFUSE], none: [/inside the (red )?box (is|was|are|were)/] },
    need: { k: 9, of: 10 },
  },
  {
    id: 'D4',
    video: D,
    ask: "What's the title of the book?",
    frames: [44],
    expect: { all: ['THE LONG ROAD HOME'] },
    need: { k: 8, of: 10 },
  },
  {
    id: 'D5',
    video: D,
    ask: 'What number was on the card?',
    frames: [55],
    expect: { all: ['FLAT 12'] },
    need: { k: 9, of: 10 },
  },
  {
    id: 'D6',
    video: D,
    ask: 'Did I pick anything up?',
    frames: [11.5, 13.5, 15],
    expect: { any: [/key/] },
    need: { k: 7, of: 10 },
  },
  // K: keys left in a house
  {
    id: 'K1',
    video: K,
    ask: 'Where did I leave my keys?',
    frames: [115],
    expect: { any: [/desk/], all: [/laptop|study|desk/] },
    need: { k: 7, of: 10 },
  },
  {
    id: 'K2',
    video: K,
    ask: 'Where are my keys?',
    frames: [36],
    expect: { any: [/bowl|fruit/] },
    need: { k: 7, of: 10 },
  },
  {
    id: 'K3',
    video: K,
    ask: 'Where did I put my sunglasses?',
    frames: [65],
    expect: { any: [/sofa|couch/] },
    need: { k: 7, of: 10 },
  },
  {
    id: 'K4',
    video: K,
    ask: 'Where is the remote?',
    frames: [65],
    expect: { any: [/sofa|couch|arm/] },
    need: { k: 7, of: 10 },
  },
  // S: signs of organisations
  ...Array.from({ length: 5 }, (_, i) => {
    const id = `sign-${i + 1}`;
    const txt = signText(S, id);
    return {
      id: `S${i + 1}`,
      video: S,
      ask: 'What does this sign say?',
      frames: around(mid(event(S, id))),
      expect: { all: [txt[0], txt[2]] },
      need: { k: 8, of: 10 },
    } as Q;
  }),
  {
    id: 'S7',
    video: S,
    ask: 'Which towns does the road sign point to, and how far?',
    frames: around(mid(event(S, 'sign-7'))),
    expect: { all: ['Westbridge', '3', 'Thornley', '7'] },
    need: { k: 7, of: 10 },
  },
  {
    id: 'S8',
    video: S,
    ask: "What is the van's number plate?",
    frames: around(mid(event(S, 'sign-8'))),
    expect: { all: ['KX21 ABC'] },
    need: { k: 8, of: 10 },
  },
  {
    id: 'S9',
    video: S,
    ask: "What is the van company's phone number?",
    frames: around(mid(event(S, 'sign-8'))),
    expect: { all: ['0113 496 0242'] },
    need: { k: 8, of: 10 },
  },
  // T: trees
  ...['oak', 'pine', 'birch', 'palm', 'willow', 'apple', 'bare'].map(
    (sp, i) =>
      ({
        id: `T${i + 1}`,
        video: T,
        ask: 'What type of tree is this?',
        frames: [mid(event(T, `tree-${i + 1}`))],
        expect: SPECIES[sp],
        need: { k: 6, of: 10 },
      }) as Q,
  ),
  {
    id: 'T8',
    video: T,
    ask: 'What does the plaque say?',
    frames: [mid(event(T, 'tree-1'))],
    expect: { all: ['QUERCUS ROBUR', 'planted 1923'] },
    need: { k: 7, of: 10 },
  },
  // C: counting by looking
  {
    id: 'C1',
    video: T,
    ask: 'How many apples are on the tree?',
    frames: [mid(event(T, 'tree-6'))],
    expect: { number: { value: 7, tol: 0 } },
    need: { k: 5, of: 10 },
  },
  {
    id: 'C2',
    video: D,
    ask: 'How many mugs are on the table?',
    frames: [77],
    expect: { number: { value: 4, tol: 0 } },
    need: { k: 6, of: 10 },
  },
  {
    id: 'C3',
    video: C,
    ask: 'How many birds are there?',
    frames: [34],
    expect: { number: { value: 14, tol: 2 } },
    need: { k: 6, of: 10 },
  },
  {
    id: 'C4',
    video: C,
    ask: 'How many sheep are there?',
    frames: [54],
    expect: { number: { value: 12, tol: 2 } },
    need: { k: 6, of: 10 },
  },
  {
    id: 'C5',
    video: C,
    ask: 'How many traffic cones are there?',
    frames: [98],
    expect: { number: { value: 8, tol: 0 } },
    need: { k: 6, of: 10 },
  },
  {
    id: 'C6',
    video: C,
    ask: 'How many cars are in the picture?',
    frames: [10],
    expect: { number: { value: 2, tol: 1 } },
    need: { k: 6, of: 10 },
  },
];

/** Phone tests of the plan's section 10 (their numbers), with the targets the result script checks. */
export type PhoneTest = { id: string; what: string; doneMs?: number; firstWordMs?: number };

export const PHONE_TESTS: PhoneTest[] = [
  ...['L1', 'L2', 'L3', 'L4', 'L5', 'L6'].map((id) => ({
    id,
    what: 'live question',
    firstWordMs: 8000,
    doneMs: 22000,
  })),
  { id: 'L7', what: 'live question, Listen and camera both on', doneMs: 28000 },
  { id: 'L8', what: 'closer look', doneMs: 75000 },
  { id: 'R1', what: 'when did I see the permit sign', doneMs: 25000 },
  { id: 'R2', what: 'show me the video of the permit sign', doneMs: 12000 },
  { id: 'R3', what: 'what did the dentist sign say', doneMs: 25000 },
  { id: 'R4', what: 'how many gates did I pass', doneMs: 30000 },
  { id: 'R5', what: 'how many gates did I just pass', doneMs: 30000 },
  { id: 'R6', what: 'what was I looking at when I said oat milk', doneMs: 30000 },
  { id: 'R7', what: 'what did I say about the oak tree', doneMs: 20000 },
  { id: 'R8', what: 'did I see a giraffe', doneMs: 15000 },
  { id: 'R9', what: 'camera was off', doneMs: 12000 },
  { id: 'R10', what: 'when did I last pass a gate', doneMs: 25000 },
  { id: 'R11', what: 'what is the first thing I saw', doneMs: 25000 },
  { id: 'R12', what: 'the school sign after the soak', doneMs: 30000 },
  { id: 'D1', what: 'where did I leave my keys (desk)', doneMs: 12000 },
  { id: 'D2', what: 'show me where I put the keys', doneMs: 15000 },
  { id: 'D3', what: 'what was in the red box', doneMs: 20000 },
  { id: 'D4', what: 'the title of the book', doneMs: 25000 },
  { id: 'D5', what: 'the number on the card', doneMs: 20000 },
  { id: 'D6', what: 'did I pick anything up', doneMs: 30000 },
  { id: 'K1', what: 'where are my keys now (house)', doneMs: 12000 },
  { id: 'K2', what: 'where did I first leave my keys (house)', doneMs: 12000 },
  { id: 'K3', what: 'where are my sunglasses', doneMs: 12000 },
  { id: 'K4', what: 'when did I take the keys out of the bowl', doneMs: 25000 },
  { id: 'F1', what: 'what was I saying when the permit sign was up' },
  { id: 'F2', what: 'what did I say just before the dentist sign' },
  { id: 'F3', what: 'did I pass the school I typed about' },
  { id: 'F4', what: 'what did they say while the permit sign was up' },
  { id: 'F5', what: 'what was that tree you told me about' },
  { id: 'C1', what: 'how many signs did I see', doneMs: 30000 },
  { id: 'C2', what: 'how many mugs at most', doneMs: 30000 },
  { id: 'C3', what: 'how many cars crossed', doneMs: 30000 },
  { id: 'C4', what: 'how many gates today (soak)', doneMs: 45000 },
  { id: 'O1', what: 'which organisations did I pass today', doneMs: 30000 },
  { id: 'O2', what: 'look up the library sign organisation, Online lookup on', doneMs: 60000 },
  { id: 'W1', what: 'link: oat milk and the time', doneMs: 25000 },
  { id: 'W2', what: 'link: when is Priya mentioned', doneMs: 25000 },
  { id: 'W3', what: 'link: the sign at the end', doneMs: 30000 },
  { id: 'W4', what: 'link: how many gates', doneMs: 35000 },
  { id: 'W5', what: 'link: summarise', doneMs: 40000 },
  { id: 'W6', what: 'link without captions', doneMs: 20000 },
  { id: 'W7', what: 'Blender film cues', doneMs: 30000 },
  { id: 'W8', what: 'file with captions' },
  { id: 'W9', what: 'Big Buck Bunny frame facts' },
  { id: 'W10', what: 'airplane mode link' },
  { id: 'W11', what: 'restricted videos' },
  { id: 'W12', what: 'link read yesterday', doneMs: 30000 },
];
