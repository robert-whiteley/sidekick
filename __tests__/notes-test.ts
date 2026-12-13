/**
 * Notes kept in Sidekick (the note tool): saved here by default with a button that opens the
 * note, read, searched, added to, changed and deleted by asking (deleting after a card that
 * says what and how many); handed to the notes app chosen in "Where notes go" instead; and the
 * notes apps found on the phone.
 */
import { setActivitySink } from '@/engine/activity';
import type { ActivityEntry } from '@/engine/activity-logic';
import { notesTool } from '@/engine/notes-tool';
import { updateSettings } from '@/engine/settings';
import { runTool } from '@/engine/tools';
import { toolByName, validateCall } from '@/engine/tools-logic';
import { setIntegrationsNative } from '@/integrations/native';
import {
  asksForAccount,
  noteAppLabel,
  noteAppsFrom,
  parseApps,
} from '@/integrations/note-apps-logic';
import {
  appendTo,
  changeNote,
  deleteCard,
  noteLine,
  noteName,
  noteText,
  splitNote,
} from '@/memory/notes-logic';

const mockOs = { OS: 'android' };
const mockShare = jest.fn(async (_c: { message: string; title?: string }) => ({}));
// The approval gate is tested in approval-test.ts; here every call passes it.
jest.mock('@/engine/approvals', () => ({ gateTool: async () => ({ ok: true, request: null }) }));
jest.mock('react-native', () => ({
  get Platform() {
    return mockOs;
  },
  Share: { share: (c: { message: string; title?: string }) => mockShare(c) },
  Linking: { openURL: async () => {} },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/interpreter', () => ({}));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/actions', () => ({ planIntent: jest.fn() }));
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/integrations/extras', () => ({ runExtra: jest.fn() }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@/memory/activity', () => ({ addActivity: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

// The notes store, in memory.
type Row = { id: number; at: number; text: string };
const mockRows: Row[] = [];
jest.mock('@/memory/notes', () => ({
  saveNote: async (title: string, body: string) => {
    const { noteText: nt } =
      jest.requireActual<typeof import('@/memory/notes-logic')>('@/memory/notes-logic');
    const text = nt(title, body);
    if (!text) return null;
    const id = mockRows.length + 1;
    mockRows.push({ id, at: 1_700_000_000_000 + id, text });
    return id;
  },
  getNote: async (id: number) => mockRows.find((r) => r.id === id) ?? null,
  listNotes: async () => [...mockRows].reverse(),
  searchNotes: async (w: string) =>
    mockRows.filter((r) => r.text.toLowerCase().includes(w.toLowerCase())),
  updateNote: async (id: number, text: string) => {
    const r = mockRows.find((x) => x.id === id);
    if (r) r.text = text;
    return !!r;
  },
  deleteNotes: async (ids: number[]) => {
    let n = 0;
    for (const id of ids) {
      const i = mockRows.findIndex((r) => r.id === id);
      if (i >= 0) {
        mockRows.splice(i, 1);
        n++;
      }
    }
    return n;
  },
}));
type Card = { text: string; label: string; run: () => Promise<boolean> };
const mockCards: Card[] = [];
jest.mock('@/engine/continue-request', () => ({
  continueAfter: (c: Card) => {
    mockCards.push(c);
    return false;
  },
}));

const NOW = new Date(2026, 10, 30, 12, 0);
const rows: ActivityEntry[] = [];
const settle = () => new Promise((r) => setTimeout(r, 0));
const KEEP = 'com.google.android.keep';
const native = {
  sendNote: jest.fn((_pkg: string, _title: string, _text: string) => true),
  shareTargets: jest.fn(() =>
    JSON.stringify([
      { label: 'Keep Notes', pkg: KEEP },
      { label: 'WhatsApp', pkg: 'com.whatsapp' },
      { label: 'Gmail', pkg: 'com.google.android.gm' },
    ]),
  ),
  launchableApps: jest.fn(() => '[]'),
};
const call = (a: Partial<{ do: string; text: string; title: string; about: string }>) => ({
  do: '',
  text: '',
  title: '',
  about: '',
  ...a,
});
/** The model: picks the numbers given, or answers in words. */
const askPicking =
  (items: number[], answer = 'From your notes: 4417.') =>
  async (prompt: string) =>
    prompt.includes('Which of them') ? JSON.stringify({ items }) : answer;

beforeEach(() => {
  mockRows.length = 0;
  mockCards.length = 0;
  rows.length = 0;
  mockOs.OS = 'android';
  mockShare.mockClear();
  Object.values(native).forEach((f) => f.mockClear());
  native.sendNote.mockReturnValue(true);
  setIntegrationsNative(native as never);
  setActivitySink(async (e) => void rows.push(e));
  updateSettings({ notesIn: 'sidekick' });
});
afterAll(() => setActivitySink(null));

describe('a note kept in Sidekick', () => {
  it('is saved at once, with a button that opens it, and recorded', async () => {
    const out = await runTool(
      'note',
      { title: 'Test note', text: 'Boiler serviced on 3 May' },
      'q',
      { now: NOW },
      NOW,
    );
    expect(native.sendNote).not.toHaveBeenCalled();
    expect(out).toEqual({
      kind: 'plan',
      plan: {
        kind: 'reply',
        text: 'Saved your note “Test note”.',
        links: [{ label: 'Open “Test note”', open: 'href:/notes/1' }],
        done: true,
      },
    });
    expect(mockRows[0].text).toBe('Test note\nBoiler serviced on 3 May');
    await settle();
    expect(rows.map((r) => [r.tool, r.app, r.item, r.open, r.status])).toEqual([
      ['note', 'Notes', 'Test note, Boiler serviced on 3 May', 'href:/notes/1', 'done'],
    ]);
  });

  it('asks what to write when empty, and keeps nothing off the record', async () => {
    const ask = askPicking([]);
    expect(await notesTool(call({}), 'q', ask, NOW)).toMatchObject({
      text: 'What should the note say?',
    });
    expect(await notesTool(call({ text: 'x' }), 'q', ask, NOW, { offRecord: true })).toMatchObject({
      text: expect.stringMatching(/off the record/),
    });
    expect(mockRows).toEqual([]);
  });

  it('never from a routine', async () => {
    expect(await runTool('note', { text: 'x' }, 'q', { routine: true }, NOW)).toBeNull();
  });
});

describe('reading, changing and deleting notes', () => {
  beforeEach(() => {
    mockRows.push(
      { id: 1, at: 1, text: 'Locker\nCode is 4417' },
      { id: 2, at: 2, text: 'Paint for the hall: Hague Blue' },
    );
  });

  it('show: the model answers from the notes', async () => {
    const prompts: string[] = [];
    const ask = async (p: string) => {
      prompts.push(p);
      return 'Your locker code is 4417.';
    };
    const out = await notesTool(call({ do: 'show', about: 'locker' }), 'locker code?', ask, NOW);
    expect(prompts[0]).toMatch(/“Locker”: Code is 4417/);
    expect(out).toMatchObject({
      text: 'Your locker code is 4417.',
      links: [{ open: 'href:/notes/1' }, { open: 'href:/memory?tab=notes' }],
    });
  });

  it('append and change the note the model picks', async () => {
    const ask = askPicking([1]);
    expect(await notesTool(call({ do: 'append', text: 'two tins' }), 'q', ask, NOW)).toMatchObject({
      text: 'Added to your note “Paint for the hall: Hague Blue”.',
      done: true,
    });
    expect(mockRows[1].text).toBe('Paint for the hall: Hague Blue\ntwo tins');
    await notesTool(call({ do: 'change', title: 'Paint' }), 'q', askPicking([1]), NOW);
    expect(mockRows[1].text).toBe('Paint\ntwo tins');
  });

  it('delete: a card says what and how many; nothing goes until it is tapped', async () => {
    const out = await notesTool(call({ do: 'delete' }), 'delete my notes', askPicking([1, 2]), NOW);
    expect(out).toMatchObject({ text: expect.stringMatching(/^That is 2 notes in Sidekick/) });
    expect(mockRows).toHaveLength(2);
    expect(mockCards[0]).toMatchObject({
      label: 'Delete 2',
      text: 'Delete 2 notes from Sidekick: “Paint for the hall: Hague Blue”, “Locker”? This can’t be undone.',
    });
    await mockCards[0].run();
    expect(mockRows).toEqual([]);
    expect(rows.map((r) => [r.tool, r.status, r.note])).toEqual([
      ['note', 'done', 'Deleted 2 notes from Sidekick.'],
    ]);
  });

  it('find and append (the catalog words): nothing new is made (phone, vc16)', async () => {
    const prompts: string[] = [];
    const ask = async (p: string) => {
      prompts.push(p);
      return p.includes('Which of them') ? JSON.stringify({ items: [1] }) : 'Code is 4417.';
    };
    // "Find my note about the locker": the words may come as text.
    expect(
      await notesTool(call({ do: 'find', text: 'locker' }), 'Find my locker note', ask, NOW),
    ).toMatchObject({ text: 'Code is 4417.' });
    expect(prompts[0]).toMatch(/Locker/);
    expect(prompts[0]).not.toMatch(/Hague Blue/);
    expect(mockRows).toHaveLength(2);
    // "Add two tins to my paint note".
    const out = await notesTool(
      call({ do: 'append', text: 'two tins', about: 'paint' }),
      'Add two tins to my paint note',
      askPicking([1]),
      NOW,
    );
    expect(out).toMatchObject({ text: 'Added to your note “Paint for the hall: Hague Blue”.' });
    expect(mockRows).toHaveLength(2);
    expect(mockRows[1].text).toBe('Paint for the hall: Hague Blue\ntwo tins');
    // "new" writes one.
    await notesTool(call({ do: 'new', text: 'Milk' }), 'q', askPicking([]), NOW);
    expect(mockRows).toHaveLength(3);
  });

  it('says so when no note is meant', async () => {
    expect(await notesTool(call({ do: 'delete' }), 'q', askPicking([]), NOW)).toMatchObject({
      text: expect.stringMatching(/^I couldn’t tell which note you mean/),
    });
    expect(mockCards).toEqual([]);
  });
});

describe('Where notes go: a notes app', () => {
  it('hands the note to the chosen app and says so (Keep may ask for an account)', async () => {
    updateSettings({ notesIn: KEEP });
    const out = await notesTool(call({ title: 'T', text: 'Milk' }), 'q', askPicking([]), NOW);
    expect(native.sendNote).toHaveBeenCalledWith(KEEP, 'T', 'Milk');
    expect(out).toEqual({
      kind: 'reply',
      text: 'I handed the note to Keep Notes. Save it there (it may ask which account first).',
      done: true,
    });
    expect(mockRows).toEqual([]);
  });

  it('an app that is gone or does not open: kept in Sidekick, and said', async () => {
    updateSettings({ notesIn: 'com.samsung.android.app.notes' });
    const out = await notesTool(call({ text: 'Milk' }), 'q', askPicking([]), NOW);
    expect(native.sendNote).not.toHaveBeenCalled();
    expect(out).toMatchObject({
      text: 'Samsung Notes didn’t open, so I saved the note in Sidekick instead.',
      done: true,
    });
    expect(mockRows).toHaveLength(1);
  });
});

describe('the notes apps on the phone', () => {
  it('share targets that are notes apps, plus known notes apps with an icon', () => {
    const apps = noteAppsFrom(
      parseApps(native.shareTargets()),
      parseApps(JSON.stringify([{ label: 'Samsung Notes', pkg: 'com.samsung.android.app.notes' }])),
    );
    expect(apps).toEqual([
      { pkg: KEEP, label: 'Keep Notes' },
      { pkg: 'com.samsung.android.app.notes', label: 'Samsung Notes' },
    ]);
    expect(noteAppsFrom([{ pkg: 'org.example.jot', label: 'Jot Notepad' }], [])).toHaveLength(1);
    expect(noteAppsFrom([{ pkg: 'app.ondevice.sidekick', label: 'Notes' }], [])).toEqual([]);
    expect(parseApps('not json')).toEqual([]);
    expect(noteAppLabel('md.obsidian', [])).toBe('Obsidian');
    expect(asksForAccount(KEEP)).toBe(true);
  });
});

describe('notes, as text', () => {
  it('title and words', () => {
    expect(noteText(' Shop ', 'Milk')).toBe('Shop\nMilk');
    expect(splitNote('Shop\nMilk\nEggs')).toEqual({ title: 'Shop', body: 'Milk\nEggs' });
    expect(splitNote('Just words')).toEqual({ title: '', body: 'Just words' });
    expect(noteName('A very long note that goes on and on about many things', 20)).toBe(
      'A very long note th…',
    );
    expect(appendTo('Shop\nMilk', 'Eggs')).toBe('Shop\nMilk\nEggs');
    expect(changeNote('Shop\nMilk', { body: 'Bread' })).toBe('Shop\nBread');
    expect(noteLine({ id: 1, at: Date.UTC(2026, 10, 3, 12), text: 'Shop\nMilk' })).toBe(
      '3 Nov 2026: “Shop”: Milk',
    );
    expect(deleteCard([{ id: 1, at: 1, text: 'Shop\nMilk' }])).toEqual({
      card: 'Delete 1 note from Sidekick: “Shop”? This can’t be undone.',
      button: 'Delete',
    });
  });

  it('the catalog line takes a request to write, find, add to, change or delete', () => {
    const spec = toolByName('note')!;
    for (const d of ['new', 'find', 'append', 'change', 'delete'])
      expect(validateCall({ tool: 'note', args: { do: d, text: 'x' } }, [spec]).ok).toBe(true);
  });

  it('a choice left out or outside the list is asked again, never a new note (phone, vc16)', () => {
    const spec = toolByName('note')!;
    expect(validateCall({ tool: 'note', args: { text: 'boiler' } }, [spec])).toEqual({
      ok: false,
      error: 'do missing',
    });
    expect(validateCall({ tool: 'note', args: { do: 'search', text: 'boiler' } }, [spec])).toEqual({
      ok: false,
      error: 'do not one of new|find|append|change|delete|keep',
    });
  });
});
