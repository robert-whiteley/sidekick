/**
 * A message that is only a list of short things ("milk", "eggs", "bread", a line each): nothing in
 * it asks for anything, so the sorter's word for it was "answer" and a pasted shopping list was
 * answered with a talk about balanced meals (phone rows, re-r12). It was never seen as a list: the
 * list check (long-input.ts isListInput) is for a list to be read and summed up, from eight items
 * and 160 letters, and only takes back a tool that was picked. Here code reads the shape alone
 * (pastedItems, any language, no words), and for that shape only the model says in one
 * word what it is: a list of things, or something else set in short lines (a poem, an address, code,
 * a chat). A list has each thing offered for the to-do list, on the card that waits for a tap. Pure;
 * tested in __tests__/pasted-list-test.ts.
 */
import { isListInput, lengthAsLetters, LIST_ITEM_CHARS, listHasMoments } from './long-input';

/** A list has this many things or more; two lines are as likely a thought and its second half. */
export const PASTED_MIN_ITEMS = 3;
/** The longest a thing may be when all are on one line: between commas, clauses are longer. */
const INLINE_ITEM_CHARS = 28;

/** What stands in front of a list's item: a bullet, a tick box, or a number with its mark. */
const BULLET =
  /^(?:(?:[-*+•‣◦▪▫●○■□·・–—]|[☐☑☒✓✔✅⬜]\uFE0F?|\[[ xX]?\]|[(（]?\p{Nd}{1,3}(?:[)）、．]|\.(?!\p{Nd})))\s*)+/u;
/** Marks between the things of a list typed on one line; a comma inside a number is none. */
const BETWEEN = /[;；•、，،\n]|,(?!\p{Nd})|(?<!\p{Nd}),/u;
/** A question mark of any of the scripts: something is asked about the list. */
const ASKS = /[?？؟\u037e¿]/u;

const clean = (s: string) => s.replace(BULLET, '').replace(/\s+/g, ' ').trim();

/** A message's things, and its heading when it has one that code can see ("For the party:"). */
type Pasted = { heading: string | null; items: string[] };

function read(q: string): Pasted | null {
  if (ASKS.test(q)) return null;
  const lines = q
    .split(/[\r\n\u2028]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const inline = lines.length === 1;
  const heading =
    (inline ? /^[^,，、;；:：]+[:：](?=\s*\p{L})/u : /^.*[:：]$/u).exec(lines[0] ?? '')?.[0] ??
    null;
  const parts = inline
    ? lines[0].slice(heading?.length ?? 0).split(BETWEEN)
    : lines.slice(heading ? 1 : 0);
  const items = parts.map(clean).filter(Boolean);
  const most = inline ? INLINE_ITEM_CHARS : LIST_ITEM_CHARS;
  return items.length >= PASTED_MIN_ITEMS &&
    items.every((i) => /\p{L}/u.test(i) && lengthAsLetters(i) <= most)
    ? { heading, items }
    : null;
}

/**
 * The things of a message shaped as a list and nothing else, their bullets and a heading with a
 * colon taken off; null for any other shape, and for plans with days and times long enough to be
 * read and summed up (long-input.ts keeps those). The shape alone does not make it a list
 * (pastedList).
 */
export const pastedItems = (q: string): string[] | null =>
  isListInput(q) && listHasMoments(q) ? null : (read(q)?.items ?? null);

/**
 * What a message of that shape is, in one word; two of the words are a list. Asked for "a list" or
 * "anything else" by letter, the model took 22 of 46 made-up look-alikes for a list; with a word
 * of its own for each kind, 3 (docs/BENCH.md, 27 Dec). The worked cases are made up.
 */
export const PASTED_SYSTEM =
  'Here is one message sent to a phone assistant, set in short lines or parts. You do not answer it. Say in one word what it is:\n' +
  'request: one part asks for something or says what to do with the other parts.\n' +
  'verse: a poem, a song or a saying.\n' +
  'chat: words said to someone, a greeting, a feeling, a thought broken into lines.\n' +
  'data: an address, contact details, code, a table, an error, scores.\n' +
  'names: names or words of one kind that nobody buys or does: places, people, bands, animals, colours, days, feelings.\n' +
  'shopping: only things to buy or pack.\n' +
  'jobs: only jobs to do, each part a job of its own (also to write, find, make, call or ask someone).\n\n' +
  (
    [
      ['toothbrush\nphone charger\nswimsuit\nsandals', 'shopping'],
      ['The rain came in\nand took the light\nwe closed the door\nand said goodnight', 'verse'],
      ['- Glühbirnen\n- Klebeband\n- 2 Pinsel', 'shopping'],
      ['which is the lightest\ntent\ntarp\nhammock', 'request'],
      ['Herr Ulf Brenner\nLindenweg 14\n50931 Köln', 'data'],
      ['洗剤\n歯ブラシ\nティッシュ', 'shopping'],
      ['もう帰るね\n今日は楽しかった\nまた来週', 'chat'],
      ['appeler le plombier\nrendre les livres\nlaver la voiture', 'jobs'],
      ['Léa : tu viens ce soir\nMarc : oui vers 20h\nLéa : super', 'chat'],
      ['let n = 3\nfor (const x of xs)\n  n += x', 'data'],
      ['harina, levadura, azúcar', 'shopping'],
      ['Lisbon, Porto, Faro', 'names'],
      ['escribe un cuento con esto\nbarco\nfaro\ngato', 'request'],
      ['lavender, beige, mustard', 'names'],
      ['按价格排列\n毛巾\n拖鞋\n雨衣', 'request'],
      ['sorry, late, traffic', 'chat'],
      ['テントを借りる\n車を洗う\n薪を買う', 'jobs'],
      ['violin\ncello\nflute\nharp', 'names'],
      ['id;price\n4;2.50\n7;3.10', 'data'],
      ['- water the ferns\n- post the parcel\n- fix the gate', 'jobs'],
    ] as const
  )
    .map(([m, w]) => `Message: ${JSON.stringify(m)}\nWord: ${w}`)
    .join('\n\n');

export const pastedPrompt = (q: string) =>
  `Message: ${JSON.stringify(q.trim().slice(0, 600))}\nWord:`;

/**
 * What the first or the last line of such a message is by itself: that is where a request about
 * the things stands ("which is cheapest" and three foods was still read as shopping). Shown with
 * the lines beside it, the model read some of these as one more thing. The cases are made up.
 */
export const PASTED_LINE_SYSTEM =
  'Here is one line of a message that lists things. You do not answer it. Say in one word what the line is by itself:\n' +
  'thing: something to buy or pack, or a job to do.\n' +
  'title: a name for a list: what the list is, or what it is for.\n' +
  'about: words about other lines: a question, half a sentence that needs them, or what to do with them (compare, translate, cook, add up, price, which one).\n\n' +
  (
    [
      ['hose', 'thing'],
      ['which is the lightest', 'about'],
      ['Fürs Basteln', 'title'],
      ['appeler le plombier', 'thing'],
      ['un cuento con esto', 'about'],
      ['vainilla', 'thing'],
      ['按价格排列', 'about'],
      ['ティッシュ', 'thing'],
      ['一番甘いのは', 'about'],
      ['ドラッグストア', 'title'],
      ['say it in Spanish', 'about'],
      ['tell Omar about the van', 'thing'],
      ['welche davon sind aus Wolle', 'about'],
      ['Schlafsack waschen', 'thing'],
      ['calories dans', 'about'],
      ['Cosas para la playa', 'title'],
      ['だしの素', 'thing'],
      ['I already have', 'about'],
      ['Saturday jobs', 'title'],
      ['2 packs of tea', 'thing'],
      ['never give me these', 'about'],
      ['取药', 'thing'],
      ['cuánto pesa cada una', 'about'],
    ] as const
  )
    .map(([m, w]) => `Line: ${JSON.stringify(m)}\nWord: ${w}`)
    .join('\n\n');

export const pastedLinePrompt = (line: string) => `Line: ${JSON.stringify(line)}\nWord:`;

/** One word, some of them in two pieces. */
export const PASTED_TOKENS = 4;

const wordOf = (text: string) => /[a-z]+/i.exec(text)?.[0].toLowerCase() ?? '';

/**
 * The things of [q] when it is only a list of them, else null: its shape by code, then the model's
 * word for the whole, for the first line (a title is left out) and for the last. Any other word,
 * or none, is no list, so the message is answered as before.
 */
export async function pastedList(
  q: string,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<string[] | null> {
  const items = pastedItems(q);
  if (!items) return null;
  const whole = wordOf(await ask(pastedPrompt(q), PASTED_SYSTEM, PASTED_TOKENS));
  if (whole !== 'shopping' && whole !== 'jobs') return null;
  const line = async (l: string) =>
    wordOf(await ask(pastedLinePrompt(l), PASTED_LINE_SYSTEM, PASTED_TOKENS));
  const heading = read(q)?.heading;
  const first = await line(heading ?? items[0]);
  if (first !== 'thing' && first !== 'title') return null;
  if ((await line(items[items.length - 1])) !== 'thing') return null;
  const things = first === 'title' && !heading ? items.slice(1) : items;
  return things.length >= PASTED_MIN_ITEMS ? things : null;
}
