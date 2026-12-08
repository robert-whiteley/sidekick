/**
 * Memory quality, the stored side, on a real SQLite database (Node's own, in memory): people with
 * no memories are pruned, broadcast voices stop being people, facts are dated and de-duplicated.
 */
import { markHeardAs, removeNote } from '@/memory/conversation-notes';
import {
  approveFact,
  listSpeakers,
  ownerLinesToScan,
  rememberExchange,
  replaceFacts,
  nameSpeaker,
  pruneEmptyPeople,
  momentsBetween,
  recentMoments,
  setSpeakerDescription,
  savedFacts,
  saveFact,
  suggestFacts,
  suggestName,
} from '@/memory/store';
import { collectPersonInfo } from '@/memory/people';
import { MIGRATIONS } from '@/memory/db';
import { parseTimeRange } from '@/memory/time-range';

type Sqlite = {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      all(...p: unknown[]): Record<string, unknown>[];
      run(...p: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    };
  };
};
const { DatabaseSync } = (
  process as unknown as { getBuiltinModule(id: string): Sqlite }
).getBuiltinModule('node:sqlite');
const mockSqlite = new DatabaseSync(':memory:');

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/places', () => ({ here: () => null, placeName: () => null }));
jest.mock('@/engine/location-track', () => ({ noteFix: async () => false }));
jest.mock('@/memory/places-store', () => ({ momentIdsAtNamedPlace: async () => null }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/db', () => ({
  ...jest.requireActual('@/memory/db'),
  getDb: async () => ({
    execute: async (sql: string, params: unknown[] = []) => {
      const st = mockSqlite.prepare(sql);
      if (/^\s*(SELECT|PRAGMA)/i.test(sql)) return { rows: st.all(...params) };
      const r = st.run(...params);
      return { rows: [], rowsAffected: Number(r.changes), insertId: Number(r.lastInsertRowid) };
    },
  }),
}));

// Sunday 29 November 2026, 16:30 local time.
const SAID = new Date(2026, 10, 29, 16, 30).getTime();

beforeAll(() => {
  // The app's tables these paths touch, as db.ts makes them (first release + every migration).
  mockSqlite.exec(`
    CREATE TABLE speakers (id INTEGER PRIMARY KEY, name TEXT, is_owner INTEGER NOT NULL DEFAULT 0,
      centroid TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, consented_at INTEGER);
    CREATE TABLE moments (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL,
      text TEXT NOT NULL DEFAULT '', speaker_id INTEGER REFERENCES speakers(id) ON DELETE SET NULL,
      photo_path TEXT, embedded INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE moments_vec (id INTEGER PRIMARY KEY);
    CREATE TABLE facts (id INTEGER PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE followups (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL,
      due_at INTEGER, all_day INTEGER NOT NULL DEFAULT 0, when_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL, created_at INTEGER NOT NULL,
      source_moment_id INTEGER REFERENCES moments(id) ON DELETE SET NULL);
  `);
  const have = (t: string) =>
    mockSqlite
      .prepare(`PRAGMA table_info(${t})`)
      .all()
      .map((r) => r.name);
  for (const m of MIGRATIONS)
    if (have(m.table).length && !have(m.table).includes(m.column)) mockSqlite.exec(m.ddl);
});

beforeEach(() => {
  for (const t of ['followups', 'facts', 'moments', 'speakers'])
    mockSqlite.exec(`DELETE FROM ${t}`);
});

const voice = (id: number, cols: Record<string, unknown> = {}) => {
  const all = { id, centroid: '[1,0]', label_no: id, ...cols };
  const keys = Object.keys(all);
  mockSqlite
    .prepare(`INSERT INTO speakers (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`)
    .run(...Object.values(all));
};
const said = (speakerId: number, text: string, at = SAID) =>
  Number(
    mockSqlite
      .prepare("INSERT INTO moments (kind, at, text, speaker_id) VALUES ('speech', ?, ?, ?)")
      .run(at, text, speakerId).lastInsertRowid,
  );
const ids = async () => (await listSpeakers()).map((s) => s.id).sort((a, b) => a - b);
const row = (id: number) => mockSqlite.prepare('SELECT * FROM speakers WHERE id = ?').all(id)[0];

describe('people with no memories', () => {
  it('are removed, except the owner and people the user wrote on', async () => {
    voice(1, { is_owner: 1 });
    voice(2); // has a line
    said(2, 'hello there');
    voice(3); // nothing left of them
    voice(4, { name: 'Gary', name_auto: 1 }); // named by the app only
    voice(5, { name: 'Sam' }); // named by the user
    voice(6, { notes: 'plumber' });
    voice(7);
    mockSqlite
      .prepare(
        "INSERT INTO facts (text, status, at, speaker_id) VALUES ('I live in Leeds', 'saved', 1, 7)",
      )
      .run();
    voice(8);
    mockSqlite
      .prepare(
        "INSERT INTO facts (text, status, at, speaker_id) VALUES ('I like jazz', 'suggested', 1, 8)",
      )
      .run();
    expect(await pruneEmptyPeople()).toBe(3);
    expect(await ids()).toEqual([1, 2, 5, 6, 7]);
    expect(await pruneEmptyPeople()).toBe(0);
  });
});

describe('labels on stored lines', () => {
  it('say what the person said or did, refined as more is heard, until their name is known', async () => {
    voice(2, { label_no: 4 });
    voice(3, { label_no: 5, description: 'woman' }); // who they seem to be (older builds)
    said(2, 'Could I have a loaf, please?');
    said(3, 'Hello.');
    const label = async (id: number) =>
      new Map((await recentMoments()).map((m) => [m.speakerId, m.speakerName])).get(id);
    expect(await label(2)).toBe('Person 4');
    expect(await label(3)).toBe('Person 5');
    await setSpeakerDescription(2, 'asked for bread');
    expect(await label(2)).toBe('Person (asked for bread)');
    await setSpeakerDescription(2, 'asked for bread and milk');
    expect(await label(2)).toBe('Person (asked for bread and milk)');
    await nameSpeaker(2, 'Sam');
    expect(await label(2)).toBe('Sam');
    voice(6, { label_no: 9 });
    said(6, 'And a loaf for me too.');
    await setSpeakerDescription(6, 'asked for bread and milk', 2);
    expect(await label(6)).toBe('Person (asked for bread and milk) 2');
    // A named person's label is not replaced by a later reading.
    await setSpeakerDescription(2, 'paid');
    expect(await label(2)).toBe('Sam');
  });
});

describe('broadcast voices', () => {
  it('stop being people: no name, no guesses, no facts, shown as TV or radio', async () => {
    voice(1, { is_owner: 1 });
    voice(2, { description: 'sports commentator', suggested_name: 'Chase', suggested_count: 2 });
    voice(3, { name: 'Gary', name_auto: 1 });
    voice(4, { name: 'Dad' }); // named by the user: never a broadcast voice
    voice(5, { heard_as: 'met' }); // took turns with the owner before
    voice(6, { notes: 'neighbour' });
    voice(7, { consented_at: 5 });
    for (const id of [2, 3, 4, 5, 6, 7]) said(id, 'and it is a goal');
    mockSqlite
      .prepare(
        "INSERT INTO facts (text, status, at, speaker_id) VALUES ('I am a striker', 'suggested', 1, 2)",
      )
      .run();
    expect((await markHeardAs([2, 3, 4, 5, 6, 7], [])).sort()).toEqual([2, 3]);
    expect(row(2)).toMatchObject({ heard_as: 'broadcast', suggested_name: null });
    expect(row(3)).toMatchObject({ heard_as: 'broadcast', name: null, name_auto: 0 });
    expect(row(4)).toMatchObject({ heard_as: null, name: 'Dad' });
    expect(row(5)).toMatchObject({ heard_as: 'met' });
    expect(mockSqlite.prepare('SELECT 1 FROM facts WHERE speaker_id = 2').all()).toEqual([]);

    const people = await listSpeakers();
    expect(
      people
        .filter((p) => p.broadcast)
        .map((p) => p.id)
        .sort(),
    ).toEqual([2, 3]);
    // Their lines stay, as a TV or radio's, not a person's.
    const names = new Map((await recentMoments()).map((m) => [m.speakerId, m.speakerName]));
    expect(names.get(2)).toBe('TV or radio');
    expect(names.get(4)).toBe('Dad');

    // Nothing more is learned about them as people.
    await suggestName(2, 'Chase', 3);
    expect(row(2)).toMatchObject({ name: null, suggested_name: null });
    await collectPersonInfo([
      { id: 99, at: SAID, speakerId: 2, isOwner: false, text: 'I live in Leeds.' },
    ]);
    await collectPersonInfo([
      { id: 98, at: SAID, speakerId: 5, isOwner: false, text: 'I live in York.' },
    ]);
    expect(mockSqlite.prepare('SELECT speaker_id FROM facts').all()).toEqual([{ speaker_id: 5 }]);
  });

  it('become people again when met or named by the user', async () => {
    voice(2, { heard_as: 'broadcast' });
    voice(3, { heard_as: 'broadcast' });
    await markHeardAs([], [2]);
    expect(row(2).heard_as).toBe('met');
    await nameSpeaker(3, 'Priya');
    expect(row(3)).toMatchObject({ heard_as: 'met', name: 'Priya' });
    // Met people are not made broadcast voices by a later TV evening.
    expect(await markHeardAs([2, 3], [])).toEqual([]);
  });

  it('removes a note begun before the talk turned out to be a broadcast', async () => {
    const note = Number(
      mockSqlite
        .prepare(
          "INSERT INTO moments (kind, at, text) VALUES ('conversation_note', 1, 'Conversation with Person 2')",
        )
        .run().lastInsertRowid,
    );
    const add = (status: string) =>
      mockSqlite
        .prepare(
          "INSERT INTO followups (kind, title, status, created_at, source_moment_id) VALUES ('todo', 'Win the league', ?, 1, ?)",
        )
        .run(status, note);
    add('suggested');
    add('approved');
    await removeNote(note);
    expect(mockSqlite.prepare('SELECT 1 FROM moments WHERE id = ?').all(note)).toEqual([]);
    expect(mockSqlite.prepare('SELECT status FROM followups').all()).toEqual([
      { status: 'approved' },
    ]);
  });
});

describe('facts as stored', () => {
  const texts = async () => (await savedFacts()).map((f) => `${f.status}: ${f.text}`).sort();

  it('dates a fact from when it was said', async () => {
    await saveFact('My appointment is tomorrow at 9', 'saved', SAID);
    await suggestFacts([{ text: 'My dentist check-up is on Friday at 2pm.', at: SAID }]);
    expect(await texts()).toEqual([
      'saved: My appointment is on Monday 30 November 2026 at 09:00',
      'suggested: My dentist check-up is on Friday 4 December 2026 at 14:00.',
    ]);
  });

  it('dates an older suggestion from when it was suggested, on approval', async () => {
    mockSqlite
      .prepare(
        "INSERT INTO facts (text, status, at) VALUES ('My appointment is tomorrow at 9.', 'suggested', ?)",
      )
      .run(SAID);
    const [f] = await savedFacts();
    await approveFact(f.id);
    expect(await texts()).toEqual([
      'saved: My appointment is on Monday 30 November 2026 at 09:00.',
    ]);
  });

  it('does not suggest empty, known or contradicting facts', async () => {
    await saveFact('My code is 4512');
    await suggestFacts([
      'My code is unknown.',
      'My code is 9921.',
      'My code is 4512.',
      'My sister is Tilda.',
      'My sister is Tilda.',
    ]);
    expect(await texts()).toEqual(['saved: My code is 4512', 'suggested: My sister is Tilda.']);
  });

  it('reads what the owner typed in the chat for facts, the question side only', async () => {
    const at = Date.now();
    await rememberExchange(
      "My sister's birthday is 4 March, what should I get her?",
      'A book token is a safe choice.',
      at,
    );
    await rememberExchange('An old question', 'An old answer', at - 5 * 86_400_000);
    const lines = await ownerLinesToScan(50, at);
    const typed = lines.filter((l) => /sister/.test(l.text));
    expect(typed).toHaveLength(1);
    expect(typed[0].text).toBe("My sister's birthday is 4 March, what should I get her?");
    expect(typed[0].toAssistant).toBe(true);
    // Typed long ago: not read after an update, or the whole chat would be gone through.
    expect(lines.some((l) => /old question/.test(l.text))).toBe(false);
  });

  it('a fact told again, or approved, takes the place of the one it corrects', async () => {
    await saveFact('My gate code is 1111');
    const old = (await savedFacts()).find((f) => f.text === 'My gate code is 1111')!;
    await replaceFacts([old.id], 'My gate code is 2222');
    let texts = (await savedFacts()).map((f) => f.text);
    expect(texts).toContain('My gate code is 2222');
    expect(texts).not.toContain('My gate code is 1111');
    // A suggestion against a saved fact is not made from speech (misheard numbers); one that
    // waits already and is approved replaces the saved value.
    await saveFact('My gate code is 3333', 'suggested');
    const waiting = (await savedFacts()).find((f) => f.text === 'My gate code is 3333')!;
    await approveFact(waiting.id);
    texts = (await savedFacts()).filter((f) => f.status === 'saved').map((f) => f.text);
    expect(texts).toContain('My gate code is 3333');
    expect(texts).not.toContain('My gate code is 2222');
  });
});

describe('recall that tries to break it', () => {
  it('"what did I say last Tuesday" reads that day and no other (time-based)', async () => {
    voice(1, { is_owner: 1 });
    const mon = new Date(2026, 11, 7, 9, 0); // Monday 7 December 2026
    const day = (d: number, h: number) => new Date(2026, 11, d, h, 0).getTime();
    said(1, 'I will pay the plumber on Friday', day(1, 10)); // Tuesday
    said(1, 'The parcel is coming on Thursday', day(2, 10)); // Wednesday
    said(1, 'I booked the dentist', day(7, 8)); // today
    const r = parseTimeRange('what did I say last Tuesday', mon)!;
    expect(r.label).toMatch(/tuesday/i);
    const got = await momentsBetween(r.from, r.to);
    expect(got.map((m) => m.text)).toEqual(['I will pay the plumber on Friday']);
  });

  it('a fact told again: the newest is listed first, and a replaced one is gone (updated facts)', async () => {
    await saveFact('I parked on level 3, bay 41', 'saved', SAID);
    await saveFact('I am vegetarian', 'saved', SAID + 1000);
    const old = (await savedFacts()).find((f) => f.text.includes('level 3'))!;
    await replaceFacts([old.id], 'I moved the car, it is now on level 5, bay 12', SAID + 2000);
    const facts = (await savedFacts()).map((f) => f.text);
    expect(facts).toEqual(['I moved the car, it is now on level 5, bay 12', 'I am vegetarian']);
    // Both told and kept (the model was not sure they are the same thing): newest first.
    await saveFact('The car is now on level 2, bay 7', 'saved', SAID + 3000);
    const all = await savedFacts();
    expect(all[0].text).toMatch(/level 2/);
    expect(all[0].at).toBeGreaterThan(all[1].at);
  });
});
