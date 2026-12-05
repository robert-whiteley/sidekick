/**
 * Vision bench: can the chat model answer about something small in a photo, and what does each
 * way of showing it more cost? Made-up 12 MP photos (vision_photos.py: a cluttered garden with
 * one white sign, 2 to 4.5 % of the photo's width, or 35 % for the "big" controls), each with a
 * question only the sign answers. ask.py hands the model the photos the way the app does
 * (shrunk to an edge, read at an image-token budget) and keeps each prompt's seconds.
 *
 * Ways compared, each on every photo:
 *   now      the app before this bench: 768 px, 140 image tokens, one look
 *   t280     1024 px, 280 tokens       t560   1536 px, 560 tokens
 *   tiles    the whole photo and its four quarters, five pictures at 140 tokens each
 *   closer   the app's closer look (src/engine/closer-look.ts, the real loop): the model may
 *            reply with a box and gets that part cut from the original, up to three times
 *   grid     a design tried: the same loop, the part named in words (top left … bottom right)
 *   several  three photos with one question (the app's several-photos prompt)
 *
 * Score per way: right answers on the small signs and on the big ones, seconds a question
 * (median, on the runner's CPU), image tokens read; for the two closer ways also how often a
 * look was asked for (on a big sign that is a wasted look) and whether the part cut held the
 * sign. The app has the photo's OCR text as well; the bench has no OCR, so the text signs
 * (number, word) are harder here than on a phone.
 */
import { readFileSync } from 'fs';

import { askWithCloserLooks } from '@/engine/closer-look';
import { LOOK_OFFER, LOOK_WORD, type Region, severalPhotosLine } from '@/engine/closer-look-logic';
import { questionPart, SYSTEM_PROMPT } from '@/engine/prompts';

import { benchDir, frac, Replay, type Turn } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => null }));

type Case = {
  id: string;
  file: string;
  width: number;
  height: number;
  kind: string;
  size: 'small' | 'big';
  question: string;
  expect: string[];
  target: [number, number, number, number];
};

const FIRST = {
  now: { edge: 768, visual_tokens: 140 },
  t280: { edge: 1024, visual_tokens: 280 },
  t560: { edge: 1536, visual_tokens: 560 },
} as const;
const APP = FIRST.now;
/** A fixed moment for the prompt's date line, so every run asks the same words. */
const NOON = new Date(2026, 11, 5, 12, 0);

const QUARTERS = ['0,0,0.5,0.5', '0.5,0,0.5,0.5', '0,0.5,0.5,0.5', '0.5,0.5,0.5,0.5'];
const TILES_LINE =
  'The first picture is the whole photo; the next four are its top left, top right, bottom ' +
  'left and bottom right quarters, enlarged.\n';

/** The design tried: the part named in words, a third of the photo each way. */
const GRID_PLACES = [
  'top left', 'top right', 'bottom left', 'bottom right',
  'top', 'bottom', 'left', 'right', 'middle',
]; // prettier-ignore
const GRID_OFFER =
  `If what the question is about is too small or unclear to see in the photo, reply only ` +
  `"${LOOK_WORD}" and where it is (top left, top, top right, left, middle, right, bottom left, ` +
  `bottom or bottom right) and you get that part enlarged.\n`;
function gridBox(reply: string): string | null {
  const m = new RegExp(`^\\s*${LOOK_WORD}\\b[\\s:]*([a-z ]+)[.\\s]*$`, 'i').exec(reply);
  const place = m && GRID_PLACES.find((p) => m[1].toLowerCase().trim().startsWith(p));
  if (!place) return null;
  const col = place.includes('left') ? 0 : place.includes('right') ? 2 : 1;
  const row = place.includes('top') ? 0 : place.includes('bottom') ? 2 : 1;
  const at = (i: number) => Math.round((i * 1000) / 3);
  return `${LOOK_WORD} ${at(row)} ${at(col)} ${at(row + 1)} ${at(col + 1)}`;
}

const right = (c: Case, reply: string) =>
  c.expect.some((e) => new RegExp(`\\b${e}\\b`, 'i').test(reply));

const partOf = (spec: string): Region => {
  const [x, y, w, h] = (spec.split('#')[1] ?? '0,0,1,1').split(',').map(Number);
  return { x, y, w, h };
};
/** Whether a cut part holds the whole sign. */
const holds = (r: Region, [x, y, w, h]: Case['target']) =>
  x >= r.x - 1e-6 && y >= r.y - 1e-6 && x + w <= r.x + r.w + 1e-6 && y + h <= r.y + r.h + 1e-6;

type Row = {
  way: string;
  id: string;
  size: string;
  ok: boolean;
  secs: number;
  tokens: number;
  looks: number;
  held: boolean | null;
  reply: string;
  asked: string[];
};

test('vision', async () => {
  const dir = benchDir();
  const cases = JSON.parse(readFileSync(`${dir}/vision-cases.json`, 'utf8')) as Case[];
  const rp = new Replay();
  const rows: Row[] = [];
  const add = (way: string, c: Case, item: string, reply: string, more?: Partial<Row>) => {
    if (!rp.done(item)) return;
    const t = rp.spent(item);
    rows.push({
      way,
      id: c.id,
      size: c.size,
      ok: right(c, reply),
      secs: Math.round(t.secs * 10) / 10,
      tokens: t.prefill,
      looks: 0,
      held: null,
      reply,
      asked: [],
      ...more,
    });
  };

  for (const c of cases) {
    const question = questionPart(c.question, NOON);
    // One look, at each size.
    for (const [way, photo] of Object.entries(FIRST)) {
      const item = `${way}:${c.id}`;
      add(
        way,
        c,
        item,
        await rp.ask(item)(question, SYSTEM_PROMPT, 0, undefined, { image: c.file, ...photo }),
      );
    }
    // The whole photo and its quarters.
    {
      const item = `tiles:${c.id}`;
      const image = [c.file, ...QUARTERS.map((q) => `${c.file}#${q}`)];
      add(
        'tiles',
        c,
        item,
        await rp.ask(item)(TILES_LINE + question, SYSTEM_PROMPT, 0, undefined, { image, ...APP }),
      );
    }
    // The closer look, through the app's loop; "grid" swaps the offer and reads the place.
    for (const way of ['closer', 'grid'] as const) {
      const item = `${way}:${c.id}`;
      const turns: Turn[] = [];
      const cuts: string[] = [];
      const asked: string[] = [];
      const r = await askWithCloserLooks({
        image: c.file,
        prompt: question,
        question,
        onText: () => {},
        ask: async (prompt, image) => {
          const said = way === 'grid' ? prompt.replace(LOOK_OFFER, GRID_OFFER) : prompt;
          const before = rp.spent(item).secs;
          let text = await rp.ask(item)(said, SYSTEM_PROMPT, 0, [...turns], {
            ...(image ? { image } : {}),
            ...APP,
          });
          turns.push(image ? [said, text, image] : [said, text]);
          asked.push(text);
          if (way === 'grid') text = gridBox(text) ?? text;
          return { text, stats: { totalMs: (rp.spent(item).secs - before) * 1000, ttftMs: 0 } };
        },
        deps: {
          size: () => ({ width: c.width, height: c.height }),
          cut: async (path, p) => {
            cuts.push(`${path}#${[p.x, p.y, p.w, p.h].map((n) => n.toFixed(4)).join(',')}`);
            return cuts[cuts.length - 1];
          },
          readText: async () => null,
          done: () => {},
          // The runner's own seconds, as measured so far for this photo.
          now: () => rp.spent(item).secs * 1000,
        },
      });
      add(way, c, item, r.text, {
        looks: r.looks,
        held: cuts.length ? holds(partOf(cuts[cuts.length - 1]), c.target) : null,
        asked,
      });
    }
  }

  // Three photos, one question: every sign must be in the answer.
  const big = cases.filter((c) => c.size === 'big');
  for (const [n, trio] of [big.slice(0, 3), big.slice(3, 6)].entries()) {
    if (trio.length < 3) continue;
    const item = `several:${n}`;
    const q =
      'Each photo has a white sign. Say what is on each sign: the first, the second and the third.';
    const reply = await rp.ask(item)(
      severalPhotosLine(3) + questionPart(q, NOON),
      SYSTEM_PROMPT,
      0,
      undefined,
      { image: trio.map((c) => c.file), ...APP },
    );
    if (!rp.done(item)) continue;
    const t = rp.spent(item);
    rows.push({
      way: 'several',
      id: trio.map((c) => c.id).join('+'),
      size: 'big',
      ok: trio.every((c) => right(c, reply)),
      secs: Math.round(t.secs * 10) / 10,
      tokens: t.prefill,
      looks: 0,
      held: null,
      reply,
      asked: [],
    });
  }

  rp.finish(() => {
    const median = (xs: number[]) => {
      const s = [...xs].sort((a, b) => a - b);
      return s.length ? s[Math.floor(s.length / 2)] : 0;
    };
    const ways = [...new Set(rows.map((r) => r.way))];
    const table = ways.map((way) => {
      const of = rows.filter((r) => r.way === way);
      const small = of.filter((r) => r.size === 'small');
      const bigs = of.filter((r) => r.size === 'big');
      const looked = of.filter((r) => r.looks > 0);
      return {
        way,
        small: frac(small.filter((r) => r.ok).length, small.length),
        big: frac(bigs.filter((r) => r.ok).length, bigs.length),
        secs: median(of.map((r) => r.secs)),
        secsSmall: median(small.map((r) => r.secs)),
        tokens: median(of.map((r) => r.tokens)),
        lookedSmall: frac(small.filter((r) => r.looks > 0).length, small.length),
        lookedBig: frac(bigs.filter((r) => r.looks > 0).length, bigs.length),
        held: frac(looked.filter((r) => r.held).length, looked.length),
      };
    });
    const line = table
      .map(
        (t) =>
          `${t.way} small ${t.small} big ${t.big} ${t.secs} s` +
          (t.way === 'closer' || t.way === 'grid'
            ? ` (looked: small ${t.lookedSmall}, big ${t.lookedBig}, held ${t.held})`
            : ''),
      )
      .join('; ');
    return {
      line: `vision: ${line}`,
      result: { table, misses: rows.filter((r) => !r.ok), rows },
    };
  });
});
