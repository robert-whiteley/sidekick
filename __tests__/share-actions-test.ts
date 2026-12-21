/** Photos and files with a message or email: where they come from, the card, and the hand-over. */
import {
  autoSend,
  beginReadBack,
  draftSummary,
  drafts,
  planIntent,
  runAction,
} from '../src/engine/actions';
import { rememberFound } from '../src/engine/found-item';
import { Platform } from 'react-native';
import { setIntegrationsNative } from '../src/integrations/native';
import { setPrefsStore, setSwitch } from '../src/integrations/prefs';
import { requestForDraft } from '../src/engine/approval-logic';
import { resolveAttach } from '../src/integrations/share';

jest.mock('../src/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
let mockMode = 'countdown';
jest.mock('../src/engine/settings', () => ({ getSettings: () => ({ actionSend: mockMode }) }));
jest.mock('../src/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('../src/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('../src/memory/outbox', () => ({
  enqueue: jest.fn(async () => {}),
  pending: jest.fn(async () => []),
  remove: jest.fn(async () => {}),
  noteFailure: jest.fn(async () => {}),
}));
jest.mock('../src/integrations/contacts', () => ({
  contactNameList: async () => ['Sam Taylor'],
  findContact: async (n: string) =>
    /sam/i.test(n)
      ? { name: 'Sam Taylor', phones: ['+441234'], emails: ['sam@example.com'] }
      : null,
}));
jest.mock('expo-constants', () => ({
  expoConfig: { extra: { google: { androidClientId: 'id.apps.googleusercontent.com' } } },
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { fileExists: (p: string) => !p.includes('gone') },
}));
let mockLast: { photoPath: string } | null = null;
jest.mock('../src/memory/store', () => ({ latestPhoto: async () => mockLast }));

const mockCopies: [string, string][] = [];
let mockPick: { canceled: boolean; result?: { uri: string; name: string; type: string }[] } = {
  canceled: true,
};
jest.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    name: string;
    exists = true;
    constructor(base: { uri: string } | string, name?: string) {
      const b = typeof base === 'string' ? base : base.uri;
      this.uri = name ? `${b}/${name}` : b;
      this.name = name ?? b.split('/').pop()!;
    }
    create() {}
    list() {
      return [];
    }
  }
  class File {
    uri: string;
    name: string;
    size = 0;
    constructor(base: { uri: string } | string, name?: string) {
      const b = typeof base === 'string' ? base : base.uri;
      this.uri = name ? `${b}/${name}` : b;
      this.name = this.uri.split('/').pop()!;
    }
    async copy(to: File) {
      mockCopies.push([this.uri, to.uri]);
      to.size = 2048;
    }
    async base64() {
      return 'QUJDREVG';
    }
    static pickFileAsync = async () => mockPick;
  }
  return { Directory, File, Paths: { cache: { uri: 'file:///cache' } } };
});

const now = new Date(2025, 10, 24, 14, 0);
const native = {
  isInstalled: () => true,
  openMessage: jest.fn(() => true),
  shareFiles: jest.fn(() => true),
  emailFiles: jest.fn(() => true),
  googleAuthorize: jest.fn(async () => 'tok'),
  googleClearToken: jest.fn(async () => {}),
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  drafts.clear();
  mockCopies.length = 0;
  mockMode = 'countdown';
  mockPick = { canceled: true };
  rememberFound(null);
  mockLast = null;
  const m = new Map<string, string>();
  setPrefsStore({ get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
  setIntegrationsNative(native as never);
});

describe('where attachments may come from', () => {
  it('"this" is the photo sent with the request, copied to the share folder', async () => {
    const r = await resolveAttach('this', { photo: '/data/cache/IMG_7.jpg', now: 5 });
    if (!('items' in r)) throw new Error(JSON.stringify(r));
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({
      kind: 'photo',
      name: 'IMG_7.jpg',
      mime: 'image/jpeg',
      source: 'sent',
      bytes: 2048,
    });
    expect(r.items[0].path).toContain('/cache/share-out/');
    expect(mockCopies[0][0]).toBe('file:///data/cache/IMG_7.jpg');
  });

  it('"this" is the kept attached file when there is no photo', async () => {
    const r = await resolveAttach('this', {
      file: { path: '/data/cache/9.pdf', name: 'Bill.pdf' },
    });
    expect(r).toMatchObject({
      items: [{ kind: 'file', mime: 'application/pdf', source: 'attached' }],
    });
  });

  it('"this" with nothing given sends nothing: no other photo is pulled in', async () => {
    expect(await resolveAttach('this', {})).toEqual({
      refusal: expect.stringMatching(/no photo or file with your request/),
    });
    expect(mockCopies).toHaveLength(0);
  });

  it('"found" is only what find_on_phone just found', async () => {
    expect(await resolveAttach('found', {})).toEqual({
      refusal: expect.stringMatching(/find it first/),
    });
    rememberFound({
      kind: 'file',
      ref: 'file:///docs/Lease.pdf',
      name: 'Lease.pdf',
      library: false,
      at: Date.now(),
    });
    const r = await resolveAttach('found', {});
    expect(r).toMatchObject({ items: [{ name: 'Lease.pdf', source: 'found' }] });
  });

  it('"last" is the last photo taken in Sidekick, only while its file is still there', async () => {
    expect(await resolveAttach('last', {})).toEqual({
      refusal: expect.stringMatching(/haven't taken a photo/),
    });
    mockLast = { photoPath: '/data/photos/gone.jpg' };
    expect(await resolveAttach('last', {})).toHaveProperty('refusal');
    mockLast = { photoPath: '/data/photos/shot.jpg' };
    expect(await resolveAttach('last', {})).toMatchObject({
      items: [{ source: 'last', name: 'shot.jpg' }],
    });
  });

  it('"pick" is what the person chooses in the picker, and nothing if they close it', async () => {
    expect(await resolveAttach('pick', {})).toEqual({
      refusal: expect.stringMatching(/No photo or file was chosen/),
    });
    mockPick = {
      canceled: false,
      result: [
        { uri: 'content://x/1', name: 'a.jpg', type: 'image/jpeg' },
        { uri: 'content://x/2', name: 'b.pdf', type: 'application/pdf' },
      ],
    };
    const r = await resolveAttach('pick', {});
    expect(r).toMatchObject({ items: [{ source: 'picked' }, { source: 'picked' }] });
  });

  it('a phone that cannot hand files over says so', async () => {
    setIntegrationsNative({ ...native, shareFiles: undefined } as never);
    expect(await resolveAttach('this', { photo: '/a.jpg' })).toEqual({
      refusal: expect.stringMatching(/can't hand photos or files/),
    });
  });
});

const item = {
  kind: 'photo' as const,
  name: 'IMG_7.jpg',
  path: '/cache/share-out/5-1/IMG_7.jpg',
  mime: 'image/jpeg',
  bytes: 2_300_000,
  source: 'sent' as const,
};

async function draftOf(intent: Parameters<typeof planIntent>[0]) {
  const p = await planIntent(intent, now);
  if (p?.kind !== 'draft') throw new Error(JSON.stringify(p));
  return p.draft;
}

describe('a message with a photo', () => {
  const msg = (app: 'whatsapp' | 'sms' | 'auto') =>
    draftOf({ type: 'message', name: 'Sam', text: 'Look', app, attachments: [item] });

  it('shows on its title and card text who chooses, and waits for Send', async () => {
    const d = await msg('whatsapp');
    expect(d.title).toBe('Message to Sam Taylor (WhatsApp), 1 photo');
    const said = draftSummary(d);
    expect(said).toMatch(/with 1 photo/);
    expect(said).toMatch(/Opens WhatsApp with 1 photo\. You choose who gets it there/);
    expect(said).toMatch(/Tap Send/);
    expect(said).not.toMatch(/in 5 seconds/);
  });

  it('the approval request names the recipient, the words and every file that will go', async () => {
    const d = await msg('whatsapp');
    const r = requestForDraft(d);
    expect(r).toMatchObject({
      risk: 'send',
      action: 'Send a message with 1 file',
      recipients: ['Sam Taylor (+441234)'],
      content: 'Look',
      attachments: [{ uri: item.path, name: 'IMG_7.jpg', kind: 'image' }],
    });
    await runAction(d.id);
    expect((native.shareFiles.mock.calls as unknown as string[][][])[0][0]).toEqual(
      r.attachments.map((a) => a.uri),
    );
  });

  it('is never counted down, sent at once or read back, whatever the sending setting', async () => {
    jest.useFakeTimers();
    for (const mode of ['countdown', 'instant'] as const) {
      const d = await msg('whatsapp');
      autoSend(d.id, mode);
      jest.advanceTimersByTime(60_000);
      expect(drafts.get(d.id)?.status).toBe('draft');
      expect(drafts.get(d.id)?.sendAt).toBeUndefined();
      expect(beginReadBack(d.id)).toBeNull();
      expect(draftSummary(d, mode)).not.toMatch(/now\.|seconds/);
    }
    expect(native.shareFiles).not.toHaveBeenCalled();
  });

  it('opens the chosen app with exactly the files on the card', async () => {
    const d = await msg('whatsapp');
    const done = await runAction(d.id);
    expect(native.shareFiles).toHaveBeenCalledWith(
      [item.path],
      ['image/jpeg'],
      'whatsapp',
      'Look',
      '+441234',
    );
    expect(done.status).toBe('sent');
    expect(done.note).toMatch(/WhatsApp.*choose who gets it there/);
    expect(native.openMessage).not.toHaveBeenCalled();
  });

  it('with no app named opens the phone share sheet', async () => {
    const d = await msg('auto');
    await runAction(d.id);
    expect(native.shareFiles).toHaveBeenCalledWith(
      [item.path],
      ['image/jpeg'],
      '',
      'Look',
      '+441234',
    );
  });

  it('says so when the app is not installed', async () => {
    native.shareFiles.mockReturnValueOnce(false);
    const done = await runAction((await msg('whatsapp')).id);
    expect(done.status).toBe('failed');
    expect(done.note).toMatch(/WhatsApp isn't installed/);
  });
});

describe('an email with files', () => {
  // Gmail through Android's Authorization API (the native module mocked above).
  beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));
  afterEach(() => jest.restoreAllMocks());
  const mail = () =>
    draftOf({
      type: 'email',
      name: 'Sam',
      subject: 'Bill',
      body: 'See attached',
      attachments: [item],
    });

  it('is sent by Sidekick from Gmail to the address on the card, with those files', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const d = await mail();
    expect(draftSummary(d)).toMatch(
      /Sidekick sends this email from your Gmail to Sam Taylor \(sam@example\.com\) with 1 photo/,
    );
    const done = await runAction(d.id);
    expect(done.status).toBe('sent');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/upload\/gmail\/v1\/users\/me\/messages\/send/);
    expect(init.headers['Content-Type']).toBe('message/rfc822');
    expect(init.body).toMatch(/To: sam@example\.com/);
    expect(init.body).toMatch(/filename="IMG_7\.jpg"/);
    expect(init.body).toMatch(/QUJDREVG/);
  });

  it('is not queued when offline: the files are not kept for later', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    const done = await runAction((await mail()).id);
    expect(done.status).toBe('failed');
    expect(done.note).toMatch(/No internet/);
  });

  it('with Gmail sending off opens the mail app addressed and filled in', async () => {
    setSwitch('email', 'send', false);
    const d = await mail();
    expect(draftSummary(d)).toMatch(/Opens your email app addressed to Sam Taylor/);
    const done = await runAction(d.id);
    expect(native.emailFiles).toHaveBeenCalledWith(
      'sam@example.com',
      'Bill',
      'See attached',
      [item.path],
      ['image/jpeg'],
    );
    expect(done.status).toBe('sent');
    expect(done.note).toMatch(/tap Send there/);
  });
});
