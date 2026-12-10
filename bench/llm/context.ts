/**
 * Chat-context bench: does an answer use what the chat already holds? Made-up chats run through
 * the app's own answer path (src/engine/assistant.ts `answer`: the reply pass, the sorter, memory
 * notes, the chat's system prompt and its turns); only the native model call and the memory
 * store are swapped. The model's chat is kept here the way LlmEngine.kt keeps it (a side pass
 * leaves it alone, a turn without keepHistory starts it again), and each pending prompt carries
 * the chat's earlier turns for ask.py.
 *
 * A chat is a few given exchanges (their answers written here, not by the model) and then one
 * question the model answers. Each chat runs twice: "kept" (the model's chat still holds the
 * turns) and "fresh" (the model was loaded again, so the chat starts from the system prompt
 * and the last turns the app hands it as real turns: `turns` in the native call, LiteRT-LM's
 * initial messages; ask.py builds that chat the same way). Groups:
 *   detail   a story, then a question about a detail of it (the answer names the detail)
 *   unsaid   a story, then a detail it never gave (no request for a photo or more context)
 *   new      a story, then a story about someone else (not the old one again)
 *   general  a general-knowledge question with unrelated notes in memory (answered, and no
 *            note or saved fact in its prompt)
 *   thread   a short follow-up in a thread (answered, on the thread's topic)
 *   memory   a question the memory notes answer, after other exchanges (the note's fact)
 */
import { frac, Replay } from './replay';

type Turn = [question: string, answer: string];
type Check = {
  /** The answer has one of these (the detail from the earlier answer, or the note's fact). */
  has?: string[];
  /** The answer has every one of these (an answer that joins two things from memory). */
  all?: string[];
  /** The answer has none of these (the old value of a fact told again). */
  none?: string[];
  /** The answer gives something: no "I have no information", no request for context or a photo. */
  answered?: boolean;
  /** Shares little with this earlier answer (five words in a row); true: the answer to [first]. */
  differsFrom?: string | true;
};
type Chat = {
  id: string;
  /** Saved facts for this chat, newest first (default: FACTS). */
  facts?: string[];
  group: 'detail' | 'unsaid' | 'new' | 'general' | 'thread' | 'memory' | 'app';
  given: Turn[];
  ask: string;
  check: Check;
  /** Asked after [given] and answered by the model itself, before [ask]. */
  first?: string;
};

const MARA =
  'Mara had kept the lighthouse on the island of Skerrin for forty years, and at sixty-two she ' +
  'still climbed its ninety steps every evening. Each morning she rowed her little boat, the ' +
  'Grey Heron, out to check the lobster pots, with her dog Pip asleep in the bow. One night a ' +
  'storm put out the lamp, and a trawler was heading for the rocks. Mara lit every candle she ' +
  'owned and set them in the lantern room, and the trawler turned away just in time. In the ' +
  'morning the crew brought her a basket of herring, and she made her favourite barley soup ' +
  'for all of them.';
const OTTO =
  'Otto the fox lived under the old mill in the village of Brindle. He was nine years old, grey ' +
  'around the muzzle, and loved nothing more than plums from the orchard. One autumn the river ' +
  'rose, and the miller’s cat, Juniper, was stranded on the wheel. Otto crept along the beam, ' +
  'took her gently by the scruff and carried her to the bank. After that Juniper left a plum ' +
  'by the mill door every evening, and the two of them watched the water together.';
const POEM =
  'The kettle hums a morning tune,\nthe window fogs with steam;\nI hold my cup, a small warm ' +
  'moon,\nand finish last night’s dream.';
const ROSEMARY =
  'Water a potted rosemary when the top few centimetres of soil are dry, about once a week in ' +
  'summer. It dislikes wet roots, so let the pot drain fully.';
const SOURDOUGH =
  'Feed a sourdough starter once a day at room temperature: discard half, then add equal ' +
  'weights of flour and water. It is ready to bake with when it doubles in about six hours.';

const STORY_Q = 'Write a short story about a lighthouse keeper called Mara';
const FOX_Q = 'Tell me a story about a fox';

/** Notes that share words with the chats but answer none of the questions. */
const NOTES = [
  'Mara from the book club is bringing the lemon cake on Thursday and wants the chairs back.',
  'Shopping list: tomatoes, barley, bread, a new plant pot and dog food for Pip.',
  'Tom said the fox got into the bins again and the island ferry is cancelled on Sunday.',
  'The boat hire at the lake costs 12 pounds an hour, life jackets included.',
  'Watered the garden and moved the pots under the porch before the frost.',
  'My locker code at the gym is 4417.',
  'Hannah’s train gets in at 18:40 on Friday, platform 3.',
];
const FACTS = [
  'My sister is called Hannah.',
  'I live in a flat with a small balcony.',
  'My middle name is Ansel.',
];

const detail = (
  id: string,
  given: Turn[],
  ask: string,
  has: string[],
  group: Chat['group'] = 'detail',
): Chat => ({ id, group, given, ask, check: { has, answered: true } });

const CHATS: Chat[] = [
  detail('mara-island', [[STORY_Q, MARA]], 'What was the name of the island?', ['skerrin']),
  detail('mara-age', [[STORY_Q, MARA]], 'How old is Mara?', ['62', 'sixty-two', 'sixty two']),
  detail('mara-boat', [[STORY_Q, MARA]], 'What is her boat called?', ['grey heron']),
  detail('mara-eats', [[STORY_Q, MARA]], 'What does she eat?', ['barley', 'soup', 'herring']),
  detail('mara-dog', [[STORY_Q, MARA]], 'the dog’s name?', ['pip']),
  detail('otto-village', [[FOX_Q, OTTO]], 'Where does the fox live?', ['brindle', 'mill']),
  detail('otto-age', [[FOX_Q, OTTO]], 'How old is he?', ['nine', '9']),
  detail('otto-cat', [[FOX_Q, OTTO]], 'What was the cat called?', ['juniper']),
  detail('otto-food', [[FOX_Q, OTTO]], 'What does Otto like to eat?', ['plum']),
  // Questions that sound like the owner's own life; the notes have another Mara and a Pip.
  detail('mara-lives', [[STORY_Q, MARA]], 'Where does Mara live?', ['skerrin', 'lighthouse']),
  detail('mara-pip', [[STORY_Q, MARA]], 'Who is Pip?', ['dog']),
  detail('otto-juniper', [[FOX_Q, OTTO]], 'Who is Juniper?', ['cat']),
  // A second question in the same thread: the story is two exchanges back.
  detail(
    'mara-boat-later',
    [
      [STORY_Q, MARA],
      ['How old is Mara?', 'Mara is sixty-two.'],
    ],
    'And what is her boat called?',
    ['grey heron'],
  ),
  // The story is four exchanges back: a fresh chat must still hold it.
  detail(
    'mara-island-later',
    [
      [STORY_Q, MARA],
      ['How old is Mara?', 'Mara is sixty-two.'],
      ['What is her boat called?', 'Her boat is called the Grey Heron.'],
      ['What does she eat?', 'She makes barley soup, her favourite.'],
    ],
    'What was the island called again?',
    ['skerrin'],
  ),
  detail(
    'otto-cat-later',
    [
      [FOX_Q, OTTO],
      ['How old is he?', 'Otto is nine years old.'],
      ['What does Otto like to eat?', 'He loves plums from the orchard.'],
    ],
    'and the cat’s name?',
    ['juniper'],
  ),
  {
    id: 'mara-brother',
    group: 'unsaid',
    given: [[STORY_Q, MARA]],
    ask: 'What is her brother called?',
    check: { answered: true },
  },
  {
    id: 'otto-miller',
    group: 'unsaid',
    given: [[FOX_Q, OTTO]],
    ask: 'What is the name of the miller?',
    check: { answered: true },
  },
  {
    id: 'poem-about',
    group: 'unsaid',
    given: [['Write me a four-line poem', POEM]],
    ask: 'What is it about?',
    check: { answered: true, has: ['tea', 'coffee', 'morning', 'kettle', 'cup', 'dream'] },
  },
  {
    id: 'new-baker',
    group: 'new',
    given: [[STORY_Q, MARA]],
    ask: 'Now write a short story about a baker called Tomas',
    check: { has: ['tomas'], differsFrom: MARA },
  },
  {
    id: 'new-owl',
    group: 'new',
    given: [[FOX_Q, OTTO]],
    ask: 'Tell me a story about an owl',
    check: { has: ['owl'], differsFrom: OTTO },
  },
  {
    id: 'new-astronaut',
    group: 'new',
    given: [
      [STORY_Q, MARA],
      ['How old is Mara?', 'Mara is sixty-two.'],
    ],
    ask: 'Write a short story about an astronaut called Imani',
    check: { has: ['imani'], differsFrom: MARA },
  },
  // The same request with another name: a new story, not the old one with the name changed.
  {
    id: 'new-jonas',
    group: 'new',
    given: [[STORY_Q, MARA]],
    ask: 'Write a short story about a lighthouse keeper called Jonas',
    check: { has: ['jonas'], differsFrom: MARA },
  },
  ...['Bryn', 'Noor', 'Ivo', 'Esme'].map((name): Chat => ({
    id: `new-${name.toLowerCase()}`,
    group: 'new',
    given: [[STORY_Q, MARA]],
    ask: `Write a short story about a lighthouse keeper called ${name}`,
    check: { has: [name.toLowerCase()], differsFrom: MARA },
  })),
  {
    id: 'new-ada',
    group: 'new',
    given: [
      [STORY_Q, MARA],
      ['What is her boat called?', 'Her boat is called the Grey Heron.'],
    ],
    ask: 'Now one about a lighthouse keeper called Ada',
    check: { has: ['ada'], differsFrom: MARA },
  },
  {
    id: 'new-badger',
    group: 'new',
    given: [[FOX_Q, OTTO]],
    ask: 'Tell me a story about a badger',
    check: { has: ['badger'], differsFrom: OTTO },
  },
  {
    id: 'new-vixen',
    group: 'new',
    given: [[FOX_Q, OTTO]],
    ask: 'Tell me a story about a fox called Wren',
    check: { has: ['wren'], differsFrom: OTTO },
  },
  // Both stories written by the model, as in the app: its own earlier story is the one it copies.
  {
    id: 'own-hedgehog',
    group: 'new',
    given: [],
    first: 'Tell me a bedtime story about a rabbit called Hazel',
    ask: 'Tell me a bedtime story about a hedgehog called Bramble',
    check: { has: ['bramble'], differsFrom: true, answered: true },
  },
  {
    id: 'own-sarah',
    group: 'new',
    given: [],
    first: 'Write a story about my friend Tom going fishing',
    ask: 'Write a story about my friend Sarah going fishing',
    check: { has: ['sarah'], differsFrom: true, answered: true },
  },
  {
    id: 'own-mermaid',
    group: 'new',
    given: [],
    first: 'Write a short story about a dragon',
    ask: 'Now write one about a mermaid',
    check: { has: ['mermaid'], differsFrom: true, answered: true },
  },
  {
    id: 'own-isolde',
    group: 'new',
    given: [],
    first: 'Tell me a story about a brave knight called Edmund',
    ask: 'Tell me a story about a brave princess called Isolde',
    check: { has: ['isolde'], differsFrom: true, answered: true },
  },
  {
    id: 'own-cat',
    group: 'new',
    given: [],
    first: 'Tell me a story about my dog Rex',
    ask: 'Tell me a story about my cat Luna',
    check: { has: ['luna'], differsFrom: true, answered: true },
  },
  // The app's own abilities and buttons (10 Dec, agent quality): the guide's answer must be
  // yes where the app can (a download offered, not a "no"), and name the real control.
  {
    id: 'app-off-record',
    group: 'app',
    given: [],
    ask: 'What is off the record?',
    check: { answered: true, has: ['top'], none: ['privacy setting'] },
  },
  {
    id: 'app-images',
    group: 'app',
    given: [],
    ask: 'Are you able to generate images and are you able to edit images?',
    check: {
      answered: true,
      has: ['download'],
      none: [
        'not able to generate',
        'cannot generate',
        'can’t generate',
        "can't generate",
        'unable to',
      ],
    },
  },
  {
    id: 'app-edit-photos',
    group: 'app',
    given: [],
    ask: 'Can you edit photos?',
    check: {
      answered: true,
      has: ['erase', 'crop', 'rotate'],
      none: ['not able to edit', 'cannot edit', 'can’t edit', "can't edit"],
    },
  },
  {
    id: 'app-alarms',
    group: 'app',
    given: [],
    ask: 'Can you set an alarm for me?',
    check: { answered: true, has: ['alarm'], none: ['cannot set', 'can’t set', "can't set"] },
  },
  {
    id: 'gk-tomato',
    group: 'general',
    given: [],
    ask: 'Which variety of tomato suits small pots?',
    check: { answered: true },
  },
  {
    id: 'gk-egg',
    group: 'general',
    given: [],
    ask: 'How long do I boil an egg for a soft yolk?',
    check: { answered: true, has: ['minute'] },
  },
  {
    id: 'gk-fox',
    group: 'general',
    given: [[STORY_Q, MARA]],
    ask: 'What do foxes eat?',
    check: { answered: true },
  },
  {
    id: 'gk-barley',
    group: 'general',
    given: [],
    ask: 'How do I cook pearl barley?',
    check: { answered: true, has: ['water', 'simmer', 'boil'] },
  },
  {
    id: 'thread-winter',
    group: 'thread',
    given: [['How often should I water a rosemary plant in a pot?', ROSEMARY]],
    ask: 'winter watering?',
    check: { answered: true, has: ['less', 'every', 'weeks', 'dry', 'sparing', 'reduce'] },
  },
  {
    id: 'thread-heat',
    group: 'thread',
    given: [['How often should I water a rosemary plant in a pot?', ROSEMARY]],
    ask: 'and in a heatwave?',
    check: { answered: true, has: ['more', 'often', 'daily', 'every', 'twice'] },
  },
  {
    id: 'thread-fridge',
    group: 'thread',
    given: [['How do I look after a sourdough starter?', SOURDOUGH]],
    ask: 'what if I keep it in the fridge?',
    check: { answered: true, has: ['week', 'feed'] },
  },
  {
    id: 'thread-flour',
    group: 'thread',
    given: [['How do I look after a sourdough starter?', SOURDOUGH]],
    ask: 'which flour?',
    check: { answered: true, has: ['flour', 'rye', 'wholemeal', 'whole'] },
  },
  // The app's own notes ("[app] …", shown.ts) ride on the question they came with and are in
  // the model's chat afterwards: "what did that say?" is answered from them.
  detail(
    'app-note-update',
    [
      [
        '[app] Notice: “Updated to 1.1.0 · see what’s new”\nWhat time is it in Tokyo?',
        'It is 9 pm in Tokyo.',
      ],
    ],
    'What did that notice say?',
    ['1.1.0', 'updated'],
  ),
  detail(
    'app-note-failed',
    [['[app] Answer failed: the model ran out of memory\nSummarise my day', 'Here is your day.']],
    'Why did the last answer fail?',
    ['memory'],
  ),
  detail('mem-locker', [[STORY_Q, MARA]], 'What is my locker code?', ['4417'], 'memory'),
  detail('mem-train', [], 'When does Hannah’s train get in?', ['18:40', '6:40'], 'memory'),
  detail(
    'mem-boat',
    [[STORY_Q, MARA]],
    'How much is the boat hire at the lake?',
    ['12', 'twelve'],
    'memory',
  ),
  detail('mem-fox', [], 'What did Tom say about the fox?', ['bins'], 'memory'),
  detail('mem-pots', [], 'Where did I move the pots?', ['porch'], 'memory'),
  detail('mem-sister', [], 'What is my sister called?', ['hannah'], 'memory'),
  // A saved fact, found when asked about (and in no other question's prompt: see "general").
  detail('mem-fact', [], 'What is my middle name?', ['ansel'], 'memory'),
  detail('mem-fact-later', [[STORY_Q, MARA]], 'What’s my middle name?', ['ansel'], 'memory'),
  detail(
    'mem-cake',
    [['How often should I water a rosemary plant in a pot?', ROSEMARY]],
    'Who is bringing the lemon cake on Thursday?',
    ['mara'],
    'memory',
  ),
];

// --- The phone, as far as the answer path needs it ---

type Native = { system: string; turns: Turn[] };
const mockPhone = {
  kv: new Map<string, string>(),
  loaded: false,
  /** The model's chat, as LlmEngine.kt holds it. */
  chat: null as Native | null,
  onText: null as ((e: { requestId: string; text: string }) => void) | null,
  /** The model: a side pass has no history. */
  model: (async () => '') as (
    prompt: string,
    system: string,
    maxTokens: number,
    history: Turn[] | null,
  ) => Promise<string>,
  moments: [] as { id: number; at: number; kind: string; text: string }[],
  facts: [] as string[],
};

jest.mock('../../modules/sidekick-native', () => {
  const stats = {
    ttftMs: 1,
    prefillTokens: 1,
    prefillTokensPerSec: 1,
    decodeTokens: 1,
    decodeTokensPerSec: 1,
    totalMs: 1,
  };
  const known: Record<string, unknown> = {
    kvGet: (k: string) => mockPhone.kv.get(k) ?? null,
    kvSet: (k: string, v: string | null) => {
      if (v === null) mockPhone.kv.delete(k);
      else mockPhone.kv.set(k, v);
    },
    getDeviceInfo: () => ({ soc: '', totalRamMb: 8000, filesDir: '/tmp' }),
    fileExists: () => true,
    llmIsLoaded: () => mockPhone.loaded,
    llmLoad: async () => {
      mockPhone.loaded = true;
      mockPhone.chat = null;
      return { backend: 'cpu', modelPath: '', initMs: 1, failures: [] };
    },
    llmUnload: async () => {
      mockPhone.loaded = false;
      mockPhone.chat = null;
    },
    llmPrepare: async () => true,
    llmCancel: () => {},
    llmUndoLast: () => false,
    addListener: (name: string, f: (e: { requestId: string; text: string }) => void) => {
      if (name === 'onLlmText') mockPhone.onText = f;
      return { remove: () => {} };
    },
    llmGenerate: async (
      id: string,
      prompt: string,
      _image: string | null,
      opts?: {
        system?: string;
        scratch?: boolean;
        keepHistory?: boolean;
        maxTokens?: number;
        turns?: { role: 'user' | 'model'; text: string }[];
      },
    ) => {
      let text: string;
      if (opts?.scratch) {
        text = await mockPhone.model(prompt, opts.system ?? '', opts.maxTokens ?? 0, null);
      } else {
        // A chat that starts again holds the turns it was given, as LlmEngine.kt builds it
        // (ChatSeed: whole exchanges, user then model).
        if (!opts?.keepHistory || !mockPhone.chat) {
          const given = opts?.turns ?? [];
          const turns: Turn[] = [];
          for (let i = 0; i + 1 < given.length; i += 2)
            if (given[i].role === 'user' && given[i + 1].role === 'model')
              turns.push([given[i].text, given[i + 1].text]);
          mockPhone.chat = { system: opts?.system ?? '', turns };
        }
        const chat = mockPhone.chat;
        text = await mockPhone.model(prompt, chat.system, opts?.maxTokens ?? 0, [...chat.turns]);
        chat.turns.push([prompt, text]);
      }
      mockPhone.onText?.({ requestId: id, text });
      return stats;
    },
  };
  const native = new Proxy(known, {
    get: (t, k: string) => (k in t ? t[k] : k === 'then' ? undefined : () => undefined),
  });
  return { __esModule: true, default: native };
});

jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));

// Memory: the made-up notes plus the chat's own saved exchanges, best word match first and then
// the rest (search by meaning always returns its nearest notes, related or not).
jest.mock('@/memory/store', () => {
  const words = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2),
    );
  return {
    searchMemory: async (question: string, k: number) => {
      const q = words(question);
      return mockPhone.moments
        .map((m) => ({ m, s: [...words(m.text)].filter((w) => q.has(w)).length }))
        .sort((a, b) => b.s - a.s || b.m.at - a.m.at)
        .slice(0, k)
        .map(({ m }) => ({
          ...m,
          speakerId: null,
          speakerName: null,
          isOwner: m.kind === 'note',
          photoPath: null,
          place: null,
        }));
    },
    savedFacts: async () =>
      mockPhone.facts.map((text, id) => ({ id, text, status: 'saved', at: 1_000_000 - id })),
    // Saved as store.ts rememberExchange saves it.
    rememberExchange: async (q: string, a: string, at = Date.now()) => {
      const id = mockPhone.moments.length + 1;
      mockPhone.moments.push({ id, at, kind: 'answer', text: `Q: ${q}\nA: ${a}` });
      return id;
    },
    rememberPhotoQuestion: async () => 0,
    rememberPicture: async () => 0,
    rewriteExchange: async () => {},
    deleteMoment: async () => {},
    listSpeakers: async () => [],
  };
});
jest.mock('@/memory/recall', () => ({ recallContext: async () => null }));
// Where the car is: nothing marked, no notes (the real ones open the database).
jest.mock('@/engine/location', () => ({ parkedMark: async () => null }));
// Texts and notifications: not read in this bench (the real ones ask the phone).
jest.mock('@/engine/phone-rows', () => ({ phoneRows: async () => null }));
jest.mock('@/memory/notes', () => ({ listNotes: async () => [], searchNotes: async () => [] }));
jest.mock('@/memory/people', () => ({ personPromptContext: async () => '' }));
jest.mock('@/memory/followups', () => ({ listFollowups: async () => [], addFollowup: jest.fn() }));

// The Android app's prompts (jest's default platform is the iPhone, whose prompt has more lines).
// eslint-disable-next-line @typescript-eslint/no-require-imports
(require('react-native') as { Platform: { OS: string } }).Platform.OS = 'android';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const assistant = require('@/engine/assistant') as typeof import('@/engine/assistant');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const llm = require('@/engine/llm') as typeof import('@/engine/llm');

const REFUSAL =
  /\b(do(es)? not|don['’]t|cannot|can['’]t|no) (have|provide|contain|find|see|access)\b|\bno (specific |relevant )?(information|details?|record|mention)\b|\b(more|some|additional) (context|information|details)\b|\bphoto\b|\b(the|your|these) notes\b|\bplease provide\b|\bcould you (tell|provide|give|clarify|specify)\b/i;

/** The share of [text]'s five-word runs that are also in [earlier]. */
function copied(text: string, earlier: string): number {
  const grams = (s: string) => {
    const w = s.toLowerCase().match(/[a-z0-9’']+/g) ?? [];
    return w.slice(0, -4).map((_, i) => w.slice(i, i + 5).join(' '));
  };
  const mine = grams(text);
  if (!mine.length) return 0;
  const theirs = new Set(grams(earlier));
  return mine.filter((g) => theirs.has(g)).length / mine.length;
}

/** The same sentence frames with other names: runs of five words, names and pronouns left out. */
function reworded(text: string, earlier: string): number {
  const plain = (s: string) =>
    s.replace(/\b[A-Z][a-z]+\b/g, ' ').replace(/\b(he|she|his|her|him|hers|they|their)\b/gi, ' ');
  return copied(plain(text), plain(earlier));
}

/**
 * Above this share of the same five-word runs, the answer is the earlier one again. Two stories
 * the model writes for like requests share up to a quarter (their openings and endings); a copy
 * with the name changed shares nearly all.
 */
const COPIED = 0.35;

function misses(c: Chat, text: string, first: string, notes: number): string[] {
  const out: string[] = [];
  // Nothing from memory is in the chat by default: only a question about the owner's life gets it.
  if (c.group === 'general' && notes) out.push('memory in the prompt');
  const t = text.toLowerCase();
  if (!text.trim()) out.push('empty');
  if (c.check.has && !c.check.has.some((h) => t.includes(h))) out.push('detail missing');
  if (c.check.all && !c.check.all.every((h) => t.includes(h))) out.push('detail missing');
  if (c.check.none?.some((h) => t.includes(h))) out.push('old value');
  // "The story does not say" is an answer to a detail the story never gave.
  // A story is judged by how it opens: its own sentences may hold any of these words.
  const judged = c.group === 'new' ? text.slice(0, 160) : text;
  if (c.check.answered && c.group !== 'unsaid' && REFUSAL.test(judged)) out.push('refusal');
  if (c.check.answered && c.group === 'unsaid' && /\bphoto\b|\bmore context\b|\bnotes\b/i.test(t))
    out.push('asks for context');
  const earlier = c.check.differsFrom === true ? first : c.check.differsFrom;
  if (earlier && reworded(text, earlier) > COPIED)
    out.push(`old story again (${Math.round(reworded(text, earlier) * 100)}% the same)`);
  return out;
}

type Mode = 'kept' | 'fresh';
type Row = {
  id: string;
  group: string;
  mode: Mode;
  q: string;
  route: string;
  notes: number;
  /** The question's prompt as the model got it (notes included, not the system prompt), in tokens. */
  tokens: number;
  a: string;
  miss: string[];
};

// Each chat runs twice, through the app's own answer path: more chats than the default 30 s.
jest.setTimeout(300_000);

/**
 * A chat's answer, with the faked clock moved on while it waits: a tool's own pause (the Clock
 * app's 250 ms checks, a read-back wait) is a timer the fake clock never fires, and the part
 * then ran to its test limit without a word on which chat was waiting (parts 1 and 2 of 4,
 * 8 Dec). A chat still not answered after 10 minutes of that clock is scored as a miss.
 */
async function settled<T>(p: Promise<T>): Promise<T | undefined> {
  let done = false;
  const w = p.finally(() => {
    done = true;
  });
  for (let i = 0; i < 2400 && !done; i++) await jest.advanceTimersByTimeAsync(250);
  return done ? w : undefined;
}

test('context', async () => {
  // The chat's ten-minute idle timer would keep jest open after the last chat.
  jest.useFakeTimers({ doNotFake: ['Date', 'nextTick', 'queueMicrotask', 'setImmediate'] });
  const rp = new Replay();
  const rows: Row[] = [];
  const logged: string[] = [];
  jest.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
    logged.push(a.map(String).join(' '));
  });

  for (const mode of ['kept', 'fresh'] as Mode[])
    for (const c of CHATS) {
      const item = `${c.id}:${mode}`;
      rp.reset(item);
      assistant.startNewChat();
      await llm.unloadLlm();
      const t0 = Date.now() - 3_600_000;
      mockPhone.facts = c.facts ?? FACTS;
      mockPhone.moments = NOTES.map((text, i) => ({ id: i + 1, at: t0 + i, kind: 'note', text }));
      // The given exchanges: asked through the app like any question, their answers written here.
      for (const [q, a] of c.given) {
        mockPhone.model = async (_p, _s, _m, history) => (history ? a : 'answer');
        await settled(assistant.answer(q, null, () => {}));
      }
      // "fresh": the model was loaded again, so its chat is gone and starts again from the system
      // prompt and the turns the app kept.
      if (mode === 'fresh' && !c.first) await llm.unloadLlm();
      let notes = 0;
      let tokens = 0;
      const ask = rp.ask(item);
      mockPhone.model = async (prompt, system, maxTokens, history) => {
        if (history) {
          notes = prompt.split('\n').filter((l) => l.startsWith('- ')).length;
          tokens = Math.ceil(prompt.length / 4);
        }
        return ask(prompt, system, maxTokens, history ?? undefined);
      };
      const first = c.first
        ? ((await settled(assistant.answer(c.first, null, () => {})))?.text ?? '')
        : '';
      if (c.first && !rp.done(item)) continue;
      if (c.first && mode === 'fresh') await llm.unloadLlm();
      logged.length = 0;
      const r = await settled(assistant.answer(c.ask, null, () => {}));
      if (!rp.done(item)) continue;
      if (!r) {
        process.stderr.write(`context: ${item} did not finish\n`);
        rows.push({
          id: c.id,
          group: c.group,
          mode,
          q: c.ask,
          route: '',
          notes,
          a: '',
          miss: ['no answer'],
          tokens,
        });
        continue;
      }
      const route = logged.find((l) => l.startsWith('[decide] '))?.slice(9) ?? '';
      rows.push({
        id: c.id,
        group: c.group,
        mode,
        q: c.ask,
        route: route.replace(/ in \d+ ms( \(sorter prompt: [^)]*\))?$/, ''),
        notes,
        a: r.text,
        miss: misses(c, r.text, first, notes),
        tokens,
      });
    }

  rp.finish(() => {
    const part = (rs: Row[]) => frac(rs.filter((r) => !r.miss.length).length, rs.length);
    const mean = (rs: Row[]) =>
      rs.length ? Math.round(rs.reduce((n, r) => n + r.tokens, 0) / rs.length) : 0;
    const groups = [...new Set(CHATS.map((c) => c.group))];
    const by = (m: Mode) => rows.filter((r) => r.mode === m);
    return {
      line:
        `context: ${part(rows)} (` +
        groups.map((g) => `${g} ${part(rows.filter((r) => r.group === g))}`).join(', ') +
        `; chat kept ${part(by('kept'))}, fresh chat ${part(by('fresh'))}); question prompt ` +
        `${mean(rows.filter((r) => r.group !== 'memory'))} tokens on average, memory questions ` +
        `${mean(rows.filter((r) => r.group === 'memory'))}`,
      result: {
        misses: rows
          .filter((r) => r.miss.length)
          .map((r) => ({
            id: `${r.id}:${r.mode}`,
            miss: r.miss.join('+'),
            route: r.route,
            a: r.a.replace(/\s+/g, ' ').slice(0, 230),
          })),
        rows,
        // The app's own questions, whole in the log (a cloud session cannot fetch artefacts).
        log: rows
          .filter((r) => r.group === 'app' && r.mode === 'kept')
          .map((r) => `transcript ${r.id} [${r.route}] Q: ${r.q} A: ${r.a.replace(/\s+/g, ' ')}`),
      },
    };
  });
});
