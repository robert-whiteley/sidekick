import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { versionLines, STATUS_PARTS, type QuickFixState } from '@/engine/app-status-logic';
import { chatTurns, Conversation } from '@/engine/conversation';
import { notices, type Notice } from '@/engine/notices';
import {
  APP_TAG,
  CONTEXT_MAX_LINES,
  CONTEXT_WINDOW_MS,
  dialogEntry,
  errorEntry,
  LINE_MAX,
  LOG_MAX,
  noticeEntry,
  offersEntry,
  outcomeEntry,
  replyEntry,
  screenLine,
  SHOWN_TYPES,
  ShownLog,
  type ShownType,
} from '@/engine/shown';
import type { ChatMessage } from '@/features/ask/chat-logic';
import { toolByName } from '@/engine/tools-logic';

jest.mock('expo-application', () => ({ applicationId: 'x', nativeApplicationVersion: '1.0.5' }));
const mockKv = new Map<string, string>();
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string | null) => (v === null ? mockKv.delete(k) : void mockKv.set(k, v)),
  },
}));

const T0 = Date.UTC(2026, 11, 6, 10, 0);
const min = (n: number) => n * 60_000;

describe('the record of what the app showed', () => {
  it('tells a note once, as one compact line, then nothing', () => {
    const log = new ShownLog();
    log.record({ type: 'notice', text: "Updated to 1.1.0 · see what's new" }, T0);
    expect(log.takeContext(T0 + 1000)).toBe(`${APP_TAG} Updated to 1.1.0 · see what's new\n`);
    expect(log.takeContext(T0 + 2000)).toBe('');
  });

  it('carries at most a few lines, the newest, and keeps the rest for the tool', () => {
    const log = new ShownLog();
    for (let i = 0; i < 6; i++) log.record({ type: 'notice', text: `note ${i}` }, T0 + i);
    const lines = log
      .takeContext(T0 + 100)
      .trim()
      .split('\n');
    expect(lines).toHaveLength(CONTEXT_MAX_LINES);
    expect(lines.at(-1)).toBe(`${APP_TAG} note 5`);
    expect(log.recentLines(T0 + 100)).toHaveLength(6);
  });

  it('does not push an old note into a new question, but the tool still has it', () => {
    const log = new ShownLog();
    log.record({ type: 'notice', text: 'old' }, T0);
    expect(log.takeContext(T0 + CONTEXT_WINDOW_MS + 1)).toBe('');
    expect(log.recentLines(T0 + CONTEXT_WINDOW_MS + 1)[0]).toMatch(/old$/);
  });

  it('keeps a bounded record, cuts long lines, and does not repeat a line posted again', () => {
    const log = new ShownLog();
    for (let i = 0; i < LOG_MAX + 10; i++) log.record({ type: 'notice', text: `n${i}` }, T0 + i);
    expect(log.all).toHaveLength(LOG_MAX);
    log.record({ type: 'notice', text: 'x'.repeat(500) }, T0 + 99);
    expect(log.all.at(-1)!.text.length).toBeLessThanOrEqual(140);
    const before = log.all.length;
    log.record({ type: 'notice', text: 'n49' }, T0 + 200);
    expect(log.all).toHaveLength(before);
  });

  it('survives a restart, told marks included', () => {
    let raw: string | null = null;
    const store = { load: () => raw, save: (s: string) => void (raw = s) };
    const a = new ShownLog(store);
    a.record({ type: 'notice', text: 'one' }, T0);
    a.takeContext(T0 + 1);
    a.record({ type: 'notice', text: 'two' }, T0 + 2);
    const b = new ShownLog(store);
    expect(b.takeContext(T0 + 3)).toBe(`${APP_TAG} two\n`);
    expect(b.recentLines(T0 + 3)).toHaveLength(2);
  });

  it('New chat: what came before is not told again, the tool still has it', () => {
    const log = new ShownLog();
    log.record({ type: 'notice', text: 'before' }, T0);
    log.markAllTold();
    expect(log.takeContext(T0 + 1)).toBe('');
    expect(log.recentLines(T0 + 1)).toHaveLength(1);
  });

  it('gives the latest error its details to the tool only, never to the context', () => {
    const log = new ShownLog();
    log.record(errorEntry('context window is full', 'Where: answer\nMessage: full'), T0);
    expect(log.takeContext(T0 + 1)).not.toMatch(/Where:/);
    const line = log.recentLines(T0 + min(2))[0];
    expect(line).toMatch(/^2 min ago: The last answer failed: context window is full/);
    expect(line).toMatch(/details: Where: answer Message: full/);
  });

  it('reads damaged saved data as an empty record', () => {
    expect(new ShownLog({ load: () => '{nope', save: () => {} }).all).toEqual([]);
  });
});

describe('every kind of note the chat shows becomes an entry', () => {
  const info: Notice = { key: 'a', kind: 'info', text: 'Frame rate lowered to cool down', at: T0 };
  const card: Notice = {
    key: 'b',
    kind: 'decision',
    text: 'Storage is nearly full. Clean up?',
    actions: [{ label: 'Clean up', id: 'go' }],
    at: T0,
  };
  const approval: Notice = {
    ...card,
    key: 'c',
    text: 'Turn on Online lookup?',
    armAt: T0,
    expiresAt: T0 + 1,
  };

  it('a line, a card, an approval card, a choice, a dialog, an error, a tool reply', () => {
    expect(noticeEntry(info)).toEqual({ type: 'notice', text: info.text });
    expect(noticeEntry(card)).toEqual({
      type: 'card',
      text: 'Card: Storage is nearly full. Clean up? [Clean up / Not now]',
    });
    expect(noticeEntry(approval).text).toBe(
      'Approval card: Turn on Online lookup? [Clean up / Cancel]',
    );
    expect(outcomeEntry(card, 'go').text).toBe(
      'Card "Storage is nearly full. Clean up?": the user chose Clean up',
    );
    expect(outcomeEntry(card, null).text).toMatch(/chose Not now$/);
    expect(outcomeEntry(approval, null).text).toMatch(/chose Cancel$/);
    expect(dialogEntry('Delete?', 'This cannot be undone').text).toBe(
      'Dialog: Delete? — This cannot be undone',
    );
    expect(errorEntry('x').type).toBe('error');
    expect(replyEntry('set a timer for 5 minutes', 'Timer set').text).toMatch(
      /^Replied to "set a timer/,
    );
  });

  it('what is drawn under an answer is one offer line, in the words on screen', () => {
    expect(offersEntry({})).toBeNull();
    expect(offersEntry({ webAsk: { question: '' } })).toBeNull();
    expect(offersEntry({ lookupOffer: true })?.text).toBe(
      'Under the last answer: button "Look it up online"',
    );
    const e = offersEntry({
      webAsk: { question: 'q' },
      source: { label: 'Saved fact' },
      links: [{ label: 'Open the note' }],
      textResult: true,
      picture: {},
    })!;
    expect(e.type).toBe('offer');
    expect(e.text).toContain('Search the web');
    expect(e.text).toContain('Sources');
    expect(e.text.length).toBeLessThanOrEqual(LINE_MAX + 40);
  });

  it('every entry type is told in context and listed by the tool', () => {
    const samples: Record<ShownType, { type: ShownType; text: string }> = {
      notice: noticeEntry(info),
      card: noticeEntry(card),
      'card-outcome': outcomeEntry(card, 'go'),
      dialog: dialogEntry('Title', 'Message'),
      error: errorEntry('boom'),
      reply: replyEntry('q', 'a'),
      offer: offersEntry({ lookupOffer: true })!,
    };
    for (const type of SHOWN_TYPES) {
      const log = new ShownLog();
      log.record(samples[type], T0);
      expect(log.recentLines(T0)).toHaveLength(1);
      expect(log.takeContext(T0)).toMatch(/^\[app\] /);
    }
    expect(Object.keys(samples).sort()).toEqual([...SHOWN_TYPES].sort());
  });
});

describe('the watcher on the real notices and dialogs', () => {
  it('records posted notices, cards, the user’s choice and a dialog', () => {
    mockKv.clear();
    jest.isolateModules(() => {
      const { startShownWatch } =
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('@/engine/shown-watch') as typeof import('@/engine/shown-watch');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { shown } = require('@/engine/shown-state') as typeof import('@/engine/shown-state');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { showDialog } = require('@/ui/Dialog') as typeof import('@/ui/Dialog');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { notices: n } = require('@/engine/notices') as typeof import('@/engine/notices');
      const stop = startShownWatch();
      n.post({
        key: 'whats-new',
        app: true,
        kind: 'info',
        text: 'Updated to 1.1.0 · see what’s new',
      });
      n.post({
        key: 'model-update',
        app: true,
        kind: 'decision',
        text: 'A better model is ready. Download?',
        actions: [{ label: 'Download', id: 'download' }],
      });
      n.act('model-update', 'download');
      n.post({
        key: 'c2',
        kind: 'decision',
        text: 'Delete 2 events?',
        actions: [{ label: 'Delete', id: 'd' }],
      });
      n.decline('c2');
      try {
        showDialog('Delete all?', 'Cannot be undone', [{ text: 'OK' }]);
      } catch {
        // the system Alert is not there in a test
      }
      stop();
      const lines = shown.recentLines().join('\n');
      expect(lines).toMatch(/Updated to 1\.1\.0/);
      expect(lines).toMatch(/Card: A better model is ready\. Download\? \[Download \/ Not now\]/);
      expect(lines).toMatch(/the user chose Download/);
      expect(lines).toMatch(/the user chose Not now/);
      expect(lines).toMatch(/Dialog: Delete all\? — Cannot be undone/);
      expect(mockKv.get('app.shown.v1')).toContain('Updated to 1.1.0');
    });
    expect(notices.all).toBeDefined();
  });
});

describe('the model’s chat holds the notes with the turn', () => {
  it('a fresh chat gets the note lines in front of the question they came with', () => {
    const c = new Conversation();
    c.record('what is new', 'Fixes.', 100, T0, `${APP_TAG} Updated to 1.1.0\n`);
    c.record('thanks', 'Welcome.', 50, T0 + 1);
    const turns = chatTurns(c.state);
    expect(turns[0].text.startsWith(`${APP_TAG} Updated to 1.1.0\n`)).toBe(true);
    expect(turns[0].text).toMatch(/Question: what is new$/);
    expect(turns[2].text.startsWith(APP_TAG)).toBe(false);
  });
});

describe('the screen the user is on', () => {
  const pages = { camera: 'Camera & audio', models: 'Models' };
  it('names it plainly, and says nothing on the chat itself', () => {
    expect(screenLine('/settings/camera', pages)).toBe(
      'The user is on the Settings › Camera & audio screen.',
    );
    expect(screenLine('/settings', pages)).toBe('The user is on the Settings screen.');
    expect(screenLine('/storage', pages)).toBe('The user is on the Storage screen.');
    expect(screenLine('/', pages)).toBe('');
    expect(screenLine(undefined, pages)).toBe('');
  });
});

describe('the app’s own state through the help tool', () => {
  it('lists the recent part as a value of help’s argument', () => {
    expect([...STATUS_PARTS]).toContain('recent');
    expect(toolByName('help')?.args.about.values).toContain('recent');
  });

  const fixes: QuickFixState = {
    enabled: false,
    wanted: false,
    embedded: true,
    fixAt: null,
    waiting: false,
    lastCheckAt: null,
  };
  const read = (
    changelog: { version: string; date: string; items: string[] } | null,
    latest = changelog,
  ) =>
    versionLines(
      {
        os: 'android',
        version: '1.1.0',
        build: '5',
        store: { state: 'current' },
        fixes,
        changelog,
        latest,
      },
      T0,
    );
  it('gives the changelog of the current version', () => {
    expect(read({ version: '1.1.0', date: '2026-12-10', items: ['Faster.'] }).join('\n')).toMatch(
      /New in 1\.1\.0 \(2026-12-10\): Faster/,
    );
  });
  it('says when this version has no notes and gives the newest ones instead', () => {
    const text = read(null, { version: '1.0.5', date: '2026-12-04', items: ['Many fixes.'] }).join(
      '\n',
    );
    expect(text).toMatch(
      /No notes are written for this version; the newest notes are for 1\.0\.5\. New in 1\.0\.5/,
    );
  });
});

/**
 * Every string the user can see in the app comes from a source that is recorded or can be
 * asked about. A new kind of source fails here until it is wired (shown-watch.ts) or listed.
 */
describe('every source of user-visible words reaches the model', () => {
  const ROOT = join(__dirname, '..', 'src');
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  const all = files(ROOT).map((p) => ({ p: p.slice(ROOT.length + 1), s: readFileSync(p, 'utf8') }));

  it('dialogs: only ui/Dialog.tsx opens a system alert or toast (it records each)', () => {
    const users = all
      .filter((f) => /\bAlert\.alert\(|ToastAndroid|Snackbar/.test(f.s))
      .map((f) => f.p);
    expect(users).toEqual(['ui/Dialog.tsx']);
  });

  it('notices: every notices.post goes through the one list the watcher listens to', () => {
    const own = all.filter((f) => /new Notices\(/.test(f.s)).map((f) => f.p);
    expect(own).toEqual(['engine/notices.ts']);
  });

  it('the chat message fields: each is in the model’s context, behind a tool, or only layout', () => {
    // Exhaustive over ChatMessage: a new field must be classified (the compiler checks the keys).
    const how: Record<keyof ChatMessage, 'text-in-chat' | 'recent' | 'tool' | 'layout'> = {
      id: 'layout',
      role: 'layout',
      // The compact line of a task that ended; its answer is the message's text.
      taskDone: 'layout',
      // The element of a task handed off from this reply: its state is the task's, shown live.
      task: 'layout',
      text: 'text-in-chat',
      at: 'layout',
      after: 'layout',
      spoken: 'layout',
      web: 'tool',
      // The article's picture under an answer: its words (title, credit) are the source's, a tool.
      leadPicture: 'tool',
      webAsk: 'recent',
      media: 'tool',
      // A card draws the answer's own words.
      card: 'text-in-chat',
      timing: 'layout',
      // What is drawn under an answer: recorded as an 'offer' line (offersEntry).
      source: 'recent',
      sourceRef: 'layout',
      lookupOffer: 'recent',
      file: 'tool',
      asked: 'text-in-chat',
      where: 'text-in-chat',
      setting: 'tool',
      draftId: 'recent',
      offRecord: 'layout',
      // A quiet reply drawn again after a restart: its words are in the chat as before.
      info: 'text-in-chat',
      pending: 'layout',
      stopped: 'layout',
      textResult: 'recent',
      momentId: 'layout',
      picture: 'tool',
      link: 'recent',
      links: 'recent',
      failed: 'recent',
      versions: 'text-in-chat',
      version: 'layout',
      part: 'text-in-chat',
    };
    expect(Object.values(how).every(Boolean)).toBe(true);
  });
});
