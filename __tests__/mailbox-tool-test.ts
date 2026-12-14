/**
 * The mailbox tool: lists and reads come back as data rows, a draft is a card and nothing is sent
 * or saved until a button is tapped, no account means a pointer to Settings, and a routine may
 * never reach it.
 */
import { notices } from '@/engine/notices';
import { forgetMailList, mailboxTool } from '@/engine/mailbox-tool';
import { forgetMail, saveMail, setMailDeps } from '@/integrations/mail';
import { NOT_IN_ROUTINES } from '@/engine/tools-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/integrations/contacts', () => ({
  findContacts: async (n: string) =>
    n === 'Bea' ? [{ name: 'Bea', emails: ['bea@y.org'], phones: [] }] : [],
}));
jest.mock('@/engine/activity', () => ({ record: jest.fn() }));

const store = new Map<string, string>();
const secure = {
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  deleteItemAsync: async (k: string) => void store.delete(k),
};
const calls: { op: string; [k: string]: unknown }[] = [];
const NOW = new Date('2026-12-14T10:00:00Z');

beforeEach(async () => {
  store.clear();
  calls.length = 0;
  forgetMailList();
  setMailDeps({
    secure,
    run: async (req) => {
      const o = JSON.parse(req);
      calls.push(o);
      if (o.op === 'search')
        return JSON.stringify({
          ok: true,
          messages: [
            {
              uid: 7,
              from: 'Ann <ann@x.org>',
              subject: 'Lunch',
              date: '2026-12-13',
              snippet: 'Noon?',
              unseen: true,
              attachments: 0,
            },
            {
              uid: 8,
              from: 'Bo <bo@y.org>',
              subject: 'Invoice',
              date: '2026-12-12',
              snippet: 'Due',
              unseen: false,
              attachments: 1,
            },
          ],
        });
      if (o.op === 'read')
        return JSON.stringify({
          ok: true,
          message: {
            uid: o.uid,
            from: 'Bo',
            to: 'me',
            date: '2026-12-12',
            subject: 'Invoice',
            body: 'Please pay',
            snippet: '',
            unseen: false,
            attachments: 0,
            truncated: false,
          },
        });
      if (o.op === 'draft') return JSON.stringify({ ok: true, folder: 'Drafts' });
      return JSON.stringify({ ok: true });
    },
  });
  await saveMail({
    host: 'imap.example.org',
    port: 993,
    user: 'me@example.org',
    pass: 'pw',
    smtpHost: 'smtp.example.org',
    smtpPort: 465,
    from: 'me@example.org',
  });
});

const card = () =>
  notices.all.find((n) => n.kind === 'decision' && n.key.startsWith('mail-draft'))!;

it('points to Settings when no mailbox is connected', async () => {
  await forgetMail();
  const r = await mailboxTool({ do: 'recent' }, NOW);
  expect(r).toMatchObject({ kind: 'reply', link: { href: '/settings/connections/mail' } });
  expect(calls).toHaveLength(0);
});

it('lists, then reads the one asked for from that list', async () => {
  const l = await mailboxTool({ do: 'search', from: 'Ann' }, NOW);
  expect(l.kind).toBe('answer');
  expect(calls[0]).toMatchObject({ op: 'search' });
  const r = await mailboxTool({ do: 'read', which: '2' }, NOW);
  expect(r.kind).toBe('answer');
  expect(calls[1]).toMatchObject({ op: 'read', uid: 8 });
});

it('a draft sends nothing until Send is tapped, and Save to Drafts never sends', async () => {
  const r = await mailboxTool(
    { do: 'compose', to: 'Bea', subject: 'Hi', body: 'See you at six' },
    NOW,
  );
  expect(r.kind).toBe('reply');
  expect(calls).toHaveLength(0);
  expect(card().text).toContain('bea@y.org');
  notices.act(card().key, 'draft', Date.now() + 60_000);
  await new Promise((res) => setTimeout(res, 20));
  expect(calls.map((c) => c.op)).toEqual(['draft']);
});

it('Send goes only after the tap', async () => {
  await mailboxTool({ do: 'compose', to: 'ann@x.org', subject: 'Hi', body: 'Yes' }, NOW);
  expect(calls).toHaveLength(0);
  notices.act(card().key, 'send', Date.now() + 60_000);
  await new Promise((res) => setTimeout(res, 20));
  expect(calls.map((c) => c.op)).toEqual(['send']);
});

it('asks instead of guessing a missing address or body', async () => {
  expect((await mailboxTool({ do: 'compose', body: 'x' }, NOW)).kind).toBe('reply');
  expect((await mailboxTool({ do: 'compose', to: 'Nobody', body: 'x' }, NOW)).kind).toBe('reply');
  expect((await mailboxTool({ do: 'compose', to: 'ann@x.org' }, NOW)).kind).toBe('reply');
  expect(calls).toHaveLength(0);
});

it('a routine cannot use the mailbox or receipts', () => {
  expect(NOT_IN_ROUTINES.has('mailbox') && NOT_IN_ROUTINES.has('receipt_rows')).toBe(true);
});
