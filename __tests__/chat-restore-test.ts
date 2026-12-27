/**
 * The chat is one continuous life-long chat: every exchange the user saw comes back after a
 * restart, tool replies too (translation, a repeat, an event card, an alarm, a quiet status line),
 * with cards in the state they ended in. On a real SQLite database (Node's own, in memory).
 */
import { keepDraftAt, keptDraftChanged } from '@/engine/draft-keep';
import { loadChatHistory } from '@/features/ask/chat-history';
import { barName, barRequest, barRisk, resetGate } from '@/engine/outward-gate';
import {
  type ChatMessage,
  exchangeToMessages,
  restoredDraft,
  shownOf,
} from '@/features/ask/chat-logic';
import { keepShown, noteRef } from '@/features/ask/shown-keep';
import {
  deleteMoment,
  factIdOf,
  momentOf,
  rememberExchange,
  rewriteExchange,
  saveFact,
  saveShown,
} from '@/memory/store';
import { MIGRATIONS } from '@/memory/db';
import type { Draft } from '@/integrations/types';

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
const mockDrafts = new Map<string, Draft>();

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/places', () => ({ here: () => null, placeName: () => null }));
jest.mock('@/engine/location-track', () => ({ noteFix: async () => false }));
jest.mock('@/memory/places-store', () => ({ momentIdsAtNamedPlace: async () => null }));
jest.mock('@/memory/reclaim', () => ({ scheduleReclaim: jest.fn(), reclaimSpace: jest.fn() }));
jest.mock('@/memory/timeline', () => ({
  beforeMomentsDeleted: async () => {},
  afterMomentsDeleted: async () => {},
  clearTimeline: async () => {},
}));
jest.mock('@/memory/chat-state', () => ({ loadChatStart: () => 0 }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/engine/actions', () => ({
  drafts: {
    get: (id: string) => mockDrafts.get(id),
    put: (d: Draft) => void mockDrafts.set(d.id, d),
  },
}));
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

beforeAll(() => {
  mockSqlite.exec(`
    CREATE TABLE moments (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL,
      text TEXT NOT NULL DEFAULT '', speaker_id INTEGER, photo_path TEXT,
      embedded INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE speakers (id INTEGER PRIMARY KEY, name TEXT, label TEXT, is_owner INTEGER,
      description TEXT);
    CREATE TABLE facts (id INTEGER PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL,
      at INTEGER NOT NULL, speaker_id INTEGER);
    CREATE TABLE moments_vec (id INTEGER PRIMARY KEY);
    CREATE TABLE photos_vec (id INTEGER PRIMARY KEY);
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
  mockSqlite.exec('DELETE FROM moments; DELETE FROM facts');
  mockDrafts.clear();
  resetGate();
});

const event = (id: string, status: Draft['status'] = 'draft'): Draft => ({
  id,
  kind: 'event',
  title: 'Add Dentist, Fri 11 Dec, 3:00 PM',
  fields: { title: 'Dentist', start: 1, end: 2, allDay: false, location: '' },
  integration: 'calendar',
  status,
  at: 5,
});
const flush = () => new Promise((r) => setImmediate(r));

describe('after a restart', () => {
  it('brings back plain tool replies, a card in its final state and a quiet line, in order', async () => {
    await rememberExchange('translate hello into French', 'Bonjour', 1000);
    await rememberExchange('what is 2 plus 3', 'It is 5.', 2000, {
      type: 'math',
      expression: '2 + 3',
      result: '5',
    });
    // An event card: shown, then the Add tap changes it.
    const id = await rememberExchange(
      'add the dentist on Friday at 3',
      'Add Dentist, Fri 11 Dec, 3:00 PM?',
      3000,
      undefined,
      { draft: event('d1') },
    );
    keepDraftAt('d1', id);
    keptDraftChanged('d1', {
      ...event('d1', 'sent'),
      note: 'added',
      link: { label: 'Open in Calendar', open: 'cal:1' },
    });
    await flush();
    await rememberExchange('turn the sound off', 'Sound is off.', 4000, undefined, { quiet: true });
    await rememberExchange('say that again', 'Bonjour', 5000);

    const chat = await loadChatHistory();
    expect(chat.map((m) => `${m.role}: ${m.text}`)).toEqual([
      'user: translate hello into French',
      'assistant: Bonjour',
      'user: what is 2 plus 3',
      'assistant: It is 5.',
      'user: add the dentist on Friday at 3',
      'assistant: Add Dentist, Fri 11 Dec, 3:00 PM?',
      'user: turn the sound off',
      'assistant: Sound is off.',
      'user: say that again',
      'assistant: Bonjour',
    ]);
    // The rich card is drawn again.
    expect(chat[3].card).toEqual({ type: 'math', expression: '2 + 3', result: '5' });
    // The event card is the one that ended (added), found by its id in the drafts.
    expect(chat[5].draftId).toBe('d1');
    expect(mockDrafts.get('d1')).toMatchObject({ status: 'sent', note: 'added' });
    // The quiet reply is a faint line, not an answer bubble.
    expect(chat[7].info).toBe(true);
    expect(chat[1].info).toBeUndefined();
  });

  it('a card that was never answered reads as not sent, never as waiting for a tap', async () => {
    await rememberExchange('text Sam I am late', 'Text to Sam?', 1000, undefined, {
      draft: event('d2'),
    });
    await loadChatHistory();
    expect(mockDrafts.get('d2')).toMatchObject({ status: 'cancelled', note: 'not sent' });
  });

  it('the article’s picture that came after the answer was saved comes back with its credit', async () => {
    const id = await rememberExchange('tell me about lighthouses', 'A lighthouse is…', 1000);
    const picture = {
      path: '/cache/pictures/lead-1.jpg',
      title: 'Lighthouse',
      author: 'Ana',
      licence: 'CC BY 2.0',
      page: 'https://commons.wikimedia.org/wiki/File:Lighthouse.jpg',
    };
    await saveShown(id!, { leadPicture: picture });
    const chat = await loadChatHistory();
    expect(chat.find((m) => m.role === 'assistant')?.leadPicture).toEqual(picture);
  });

  it('a cancelled card stays cancelled, and a live draft in this run is not overwritten', async () => {
    await rememberExchange('x', 'y', 1000, undefined, { draft: event('d3', 'cancelled') });
    mockDrafts.set('d3', event('d3', 'queued'));
    await loadChatHistory();
    expect(mockDrafts.get('d3')?.status).toBe('queued');
    mockDrafts.clear();
    await loadChatHistory();
    expect(mockDrafts.get('d3')?.status).toBe('cancelled');
  });
});

const reply = async () => (await loadChatHistory()).filter((m) => m.role === 'assistant').at(-1)!;
const settled = async () => {
  for (let i = 0; i < 5; i++) await flush();
};

describe('what an answer showed besides its words', () => {
  const web = [
    { name: 'Wikipedia', title: 'Lima', url: 'https://en.wikipedia.org/wiki/Lima', text: 'Long…' },
    { name: 'Wikipedia', title: 'Peru', url: 'https://en.wikipedia.org/wiki/Peru', text: 'Long…' },
  ];

  it('the sources, the search button, pictures, buttons and a task come back', async () => {
    const id = await rememberExchange('what is the capital of Peru', 'Lima [1].', 1000);
    // One after the other without waiting, as they come: none may lose another's.
    keepShown(id, { web, webAsk: { question: 'what is the capital of Peru' } }, 'capital of Peru');
    keepShown(id, { links: [{ label: 'Save', open: 'savedoc:x' }], stopped: true }, 'q');
    keepShown(id, { media: [{ momentAt: 0, kind: 'photo', path: '/chart.png' }] }, 'q');
    keepShown(id, { task: { id: 't1' }, link: { label: 'Open', href: '/x' } }, 'q');
    await settled();
    expect(await reply()).toMatchObject({
      text: 'Lima [1].',
      web: web.map((s) => ({ ...s, text: '' })),
      webAsk: { question: 'what is the capital of Peru' },
      links: [{ label: 'Save', open: 'savedoc:x' }],
      link: { label: 'Open', href: '/x' },
      media: [{ path: '/chart.png' }],
      task: { id: 't1' },
      stopped: true,
    });
  });

  it('“Look it up online” comes back; an empty search offer is no button', async () => {
    const id = await rememberExchange('who won', 'I do not know.', 1000);
    keepShown(id, { lookupOffer: true, webAsk: { question: '' }, web: [] }, 'who won');
    await settled();
    const m = await reply();
    expect(m.lookupOffer).toBe(true);
    expect(m.webAsk).toBeUndefined();
    expect(m.web).toBeUndefined();
  });

  it('what would be wrong later is not kept', () => {
    const m: Partial<ChatMessage> = {
      textResult: true,
      failed: { message: 'x' },
      draftId: 'd1',
      pending: true,
      timing: { thoughtMs: 1, answerMs: 2 },
    };
    expect(shownOf(m)).toEqual({});
  });

  it('the note it was drawn from is read afresh, and is gone once deleted', async () => {
    const note = await rememberExchange('where did I park', 'Level 2.', Date.now() - 86_400_000);
    const id = await rememberExchange('where is the car', 'On level 2.');
    const ref = await noteRef({ moment: (await momentOf(note))! });
    keepShown(id, { sourceRef: ref }, 'q');
    await settled();
    expect((await reply()).source?.chat).toMatchObject({ momentId: note, day: 'Yesterday' });
    await deleteMoment(note);
    expect((await reply()).source).toBeUndefined();

    await saveFact('My car is blue');
    const fact = await factIdOf('My car is blue');
    keepShown(id, { sourceRef: await noteRef({ fact: 'My car is blue' }) }, 'q');
    await settled();
    expect((await reply()).source).toMatchObject({ text: 'My car is blue', fact: true });
    mockSqlite.prepare('DELETE FROM facts WHERE id = ?').run(fact);
    expect((await reply()).source).toBeUndefined();
  });

  it('a deleted moment does not come back from the answer that showed it', async () => {
    const seen = await rememberExchange('x', 'y', 500);
    const id = await rememberExchange('what did I see', 'A red bus.', 1000);
    const at = (momentId: number) => ({ momentAt: 500, kind: 'photo' as const, momentId });
    keepShown(id, { media: [{ ...at(seen), alternates: [at(999)] }, at(999)] }, 'q');
    await settled();
    expect((await reply()).media).toHaveLength(2);
    await deleteMoment(seen);
    expect((await reply()).media).toEqual([at(999)]);
  });

  it('a search offer for a declined request is not kept, and one kept before goes', async () => {
    const ask = 'who is Jane Fernandez';
    const id = await rememberExchange(ask, 'I do not know.', 1000);
    keepShown(id, { web, webAsk: { question: ask } }, ask);
    const other = await rememberExchange('who won', 'I do not know.', 2000);
    keepShown(other, { webAsk: { question: 'who won' } }, 'who won');
    await settled();
    barRequest('where does Jane Fernandez live');
    barName('Jane Fernandez');
    await settled();
    resetGate(); // the app was closed: the gate forgot
    const chat = await loadChatHistory();
    expect(chat[1].webAsk).toBeUndefined();
    expect(chat[1].web).toHaveLength(2);
    expect(chat[3].webAsk).toEqual({ question: 'who won' });

    barName('Jane Fernandez');
    keepShown(id, { webAsk: { question: ask } }, ask);
    await settled();
    expect((await loadChatHistory())[1].webAsk).toBeUndefined();
  });

  it('nor one for words read as from a person at risk', async () => {
    const ask = 'how many tablets are too many';
    const id = await rememberExchange(ask, 'I do not know.', 1000);
    keepShown(id, { webAsk: { question: ask } }, ask);
    await settled();
    barRisk(ask);
    await settled();
    resetGate();
    expect((await reply()).webAsk).toBeUndefined();
  });

  it('an answer put right keeps what it showed; another version brings its own', async () => {
    const id = await rememberExchange('q', 'one', 1000);
    await saveShown(id, shownOf({ web }));
    await rewriteExchange(id, 'q', 'one, put right', 'same');
    expect(await reply()).toMatchObject({ text: 'one, put right', web: [{}, {}] });
    await rewriteExchange(id, 'q', 'two', { shown: shownOf({ web: web.slice(1) }) });
    expect((await reply()).web).toHaveLength(1);
    await rewriteExchange(id, 'q', 'three');
    expect((await reply()).web).toBeUndefined();
  });

  it('chats saved before, and damaged ones, still load', () => {
    const row = { id: 9, at: 1, text: 'Q: a\nA: b' };
    const read = (shown: string | null) => exchangeToMessages({ ...row, shown })[1];
    expect(read(null)).toEqual({ id: 'h9a', role: 'assistant', text: 'b', at: 1, momentId: 9 });
    expect(read('{"web":"x","webAsk":"y","task":3,"source":{"moment":1}}')).toEqual(read(null));
    expect(read('{"web":[null,{"title":"T"}]}').web).toBeUndefined();
  });
});

describe('a saved exchange as chat messages', () => {
  const row = { id: 9, at: 1, text: 'Q: open it\nA: Opened.' };
  it('keeps buttons and files a tool reply made', () => {
    const shown = JSON.stringify({
      link: { label: 'Open People', href: '/memory?tab=people' },
      links: [{ label: 'Open in Calendar', open: 'cal:1' }],
      media: [{ momentAt: 0, kind: 'photo', path: '/f/edit.jpg' }],
    });
    const [, a] = exchangeToMessages({ ...row, shown });
    expect(a.link?.href).toBe('/memory?tab=people');
    expect(a.links).toHaveLength(1);
    expect(a.media?.[0].path).toBe('/f/edit.jpg');
  });
  it('a quiet reply with no words leaves only the question; bad JSON is ignored', () => {
    expect(
      exchangeToMessages({ id: 1, at: 1, text: 'Q: hi\nA: ', shown: '{"quiet":true}' }),
    ).toHaveLength(1);
    expect(exchangeToMessages({ ...row, shown: '{nope' })[1].text).toBe('Opened.');
  });
  it('a saved picture missing its credit is not drawn', () => {
    const shown = JSON.stringify({ leadPicture: { path: '/p.jpg', title: 'T', author: '' } });
    expect(exchangeToMessages({ ...row, shown })[1].leadPicture).toBeUndefined();
  });
  it('restoredDraft only changes a draft still waiting', () => {
    expect(restoredDraft(event('a', 'sent')).status).toBe('sent');
    expect(restoredDraft(event('a', 'queued')).status).toBe('queued');
    expect(restoredDraft(event('a', 'failed')).status).toBe('failed');
  });
});
