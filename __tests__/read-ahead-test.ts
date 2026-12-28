/**
 * No check ships with a cold prompt: every fixed prompt asked as a side pass is read ahead and
 * its read-in state kept (decide.ts CHECK_PROMPTS, startPrompts), or is named below with the
 * reason it is not. A prompt in neither is read in front of the first request that needs it, at
 * about 58 tokens a second on a Pixel 5 (docs/perf/pass-budget-1223.md).
 *
 * Read from the source, so a new ask fails here before it reaches a phone.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { CHECK_PROMPTS, startPrompts } from '@/engine/decide';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({}));

const ROOT = join(__dirname, '..', 'src');
const files: string[] = [];
(function walk(dir: string) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f)) files.push(p);
  }
})(ROOT);
const source = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

/** The names in decide.ts's list, as written there. */
const listed = new Set(
  [
    .../CHECK_PROMPTS: readonly string\[\] = \[([\s\S]*?)\n\];/
      .exec(source('engine/decide.ts'))![1]
      .matchAll(/\b([A-Z_]+_SYSTEM)\b/g),
  ].map((m) => m[1]),
);
/** Read in at each start and kept in memory (decide.ts startPrompts). */
const AT_START = new Set(['HARM_SYSTEM', 'CARE_CHECK_SYSTEM', 'REPLY_SYSTEM', 'ASKED_SYSTEM']);

/**
 * Fixed prompts that are not read ahead, each with its reason. Adding a name here needs one: "it
 * is short" is none (a 100-token prompt is 1.7 s in front of every use).
 */
const NOT_READ_AHEAD: Record<string, string> = {
  // The model's own chats, kept in memory by the engine while they run.
  AGENT_SYSTEM: 'a task of several steps: its chat is kept while it runs',
  JUDGE_SYSTEM: 'the same task: kept while it runs',
  SUMMARY_SYSTEM: 'folds a long chat after its answer; nobody waits for it',
  WEB_OFFER_SYSTEM: 'asked after the answer is on the screen',
  ROUTER_SYSTEM: 'the argument pass: kept in memory, and each tool’s own prompt on disk when used',
  HALF_SYSTEM: 'a long input read in halves: each half is far longer than the prompt',
  // Not kept yet: read afresh at each use, on paths with work of their own in front of the person
  // (a photo, a file, a call, a search of memory). To be kept when one shows up in a phone's log.
  CALENDAR_ENTRY_SYSTEM:
    'only when a calendar deletion may also mean a saved fact; gave its place to PRODUCT_SYSTEM',
  CALL_SYSTEM: 'a call’s voice: asked while the call is set up',
  DOC_SYSTEM: 'saving a document: after the text is written',
  LOOK_BACK_SYSTEM: 'only for a request about a photo taken earlier',
  MISSED_SYSTEM: 'only for "what did I miss"',
  PHOTO_PICK_SYSTEM: 'only with several photos in the chat',
  PICTURE_CHECK_SYSTEM: 'after a picture is made, which takes far longer',
  PLAN_SYSTEM: 'a wide search of memory, with progress shown',
  RECEIPT_SYSTEM: 'reading a receipt photo',
  SET_PHOTOS_SYSTEM: 'a set of photos shared from another app',
};

/**
 * Taken out of the list for room (KvPersist.kt MAX_SIDE_BYTES), each for a request few people make
 * often and none a safety check. Read when first needed, then kept on disk like the listed ones.
 */
const FOR_ROOM: Record<string, string> = {
  CALLER_SYSTEM: 'only after a pick few requests go to (CALLER_STRAYS)',
  PAST_SYSTEM: 'only after that one says yes',
  NAMING_SYSTEM: 'only after a pick a name given strays to (NAMING_STRAYS)',
  DROP_REMINDER_SYSTEM: 'only for a request that names a reminder on the list',
  EVERY_DAY_SYSTEM: 'only for a calendar event on a weekday named in words no reader here reads',
  MOVE_DAY_SYSTEM: 'only for a move or change whose new day the readers here do not settle',
  HABIT_SYSTEM: 'only for a weekday named with no clear word for a repeat',
  OFFLINE_SYSTEM: 'only for a request with the app’s word for going online',
  REPEAT_END_SYSTEM: 'only for a repeat with words left over that may say when it ends',
  TRANSLATE_SYSTEM: 'only after a translate pick, which few requests get',
  FORECAST_SYSTEM: 'only for a forecast asked with Online off',
  PLACE_NAME_SYSTEM: 'only for a forecast of a place named',
  STRAY_SYSTEM: 'only for a clear or delete that names nothing',
  PART_SYSTEM: 'only for a question about free time that names no hours',
  OWN_NAME_SYSTEM: 'only for a forecast of a place the offline list does not have by that name',
  STORAGE_PART_SYSTEM: 'only after a question about storage was filled',
  DAYS_SYSTEM: 'only after a pick of the travel links, which few requests get',
  ENGLISH_SYSTEM: 'only for notifications of an app by a name the phone does not show it under',
};

type Ask = { name: string; at: string; kept: boolean };
const asks: Ask[] = [];
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  for (const m of s.matchAll(/system: ([A-Z_]+_SYSTEM)\b/g)) {
    const after = s.slice(m.index, m.index + 600);
    const end = after.search(/\n\s*\}\)/);
    const options = after.slice(0, end < 0 ? 600 : end);
    asks.push({
      name: m[1],
      at: `${f.slice(ROOT.length + 1)}:${s.slice(0, m.index).split('\n').length}`,
      kept: /\b(?:diskSystem|cacheSystem)\b/.test(options),
    });
  }
}

describe('every fixed prompt of a side pass is read ahead, or says why not', () => {
  it('finds the asks', () => {
    expect(asks.length).toBeGreaterThan(30);
    expect(asks.map((a) => a.name)).toEqual(
      expect.arrayContaining(['CRISIS_SYSTEM', 'TOLD_SYSTEM']),
    );
  });

  it('a prompt asked with `system:` is in the list, read at the start, or an exception', () => {
    const cold = asks.filter(
      (a) =>
        !listed.has(a.name) &&
        !AT_START.has(a.name) &&
        !(a.name in NOT_READ_AHEAD) &&
        !(a.name in FOR_ROOM),
    );
    expect(cold.map((a) => `${a.name} (${a.at}): add it to CHECK_PROMPTS in decide.ts`)).toEqual(
      [],
    );
  });

  it('a listed prompt is asked from its kept state, not read afresh', () => {
    const afresh = asks.filter((a) => (listed.has(a.name) || AT_START.has(a.name)) && !a.kept);
    expect(afresh.map((a) => `${a.name} (${a.at}): ask it with diskSystem: true`)).toEqual([]);
  });

  it('the prompts the tools keep on disk for their cards are in the list too, or say why not', () => {
    const kept = /diskSystem:\s*\n?([\s\S]*?),\n\s*\}\)/.exec(source('engine/tools.ts'))![1];
    const names = [...kept.matchAll(/system === ([A-Z_]+_SYSTEM)\b/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(3);
    expect(names.filter((n) => !listed.has(n) && !(n in FOR_ROOM))).toEqual([]);
  });

  it('the phone has room for the saved state of every one, and a dozen tools’ beside them', () => {
    // Pixel 5, 27 Dec: 34 checks outgrew a limit set for a dozen, so each start read the last
    // three again (4 to 8 s each) and every tool's argument prompt was pushed out.
    const kt = readFileSync(
      join(
        ROOT,
        '../modules/sidekick-native/android/src/main/java/dev/sidekick/engine/KvPersist.kt',
      ),
      'utf8',
    );
    const maxFiles = Number(/MAX_SIDE_FILES = (\d+)/.exec(kt)![1]);
    const maxBytes = /MAX_SIDE_BYTES = ([\dL* ]+)/
      .exec(kt)![1]
      .replace(/L/g, '')
      .split('*')
      .reduce((n, x) => n * Number(x), 1);
    // A state takes about 38 KB a token (Pixel 5, 22 Dec), at four characters a token, in steps
    // of 128 tokens (an estimate: it gives the overflow seen on 27 Dec).
    const bytes = (chars: number) => Math.ceil(chars / 4 / 128) * 128 * 38 * 1024;
    const fixed = [...startPrompts(false), ...CHECK_PROMPTS].map((p) => bytes(p.length));
    const tools = Array<number>(12).fill(bytes(1000));
    const all = [...fixed, ...tools];
    expect(all.length).toBeLessThanOrEqual(maxFiles);
    expect(all.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(maxBytes);
  });

  it('one taken out for room is still kept on disk once read, and still asked', () => {
    const src = files.map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const n of Object.keys(FOR_ROOM)) {
      expect(listed.has(n)).toBe(false);
      expect(src).toContain(`export const ${n} =`);
      expect(asks.filter((a) => a.name === n && !a.kept)).toEqual([]);
    }
  });

  it('no exception is also listed, and every exception still exists', () => {
    const used = new Set(asks.map((a) => a.name));
    for (const n of Object.keys(NOT_READ_AHEAD)) {
      expect(listed.has(n)).toBe(false);
      expect(used.has(n)).toBe(true);
    }
  });

  it('the list names each prompt once, the crisis check’s first, and none read at the start', () => {
    expect(new Set(CHECK_PROMPTS).size).toBe(CHECK_PROMPTS.length);
    expect(CHECK_PROMPTS.length).toBe(listed.size);
    expect([...listed][0]).toBe('CRISIS_SYSTEM');
    for (const p of startPrompts(false)) expect(CHECK_PROMPTS).not.toContain(p);
  });
});
