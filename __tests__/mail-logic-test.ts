/** Mail settings and rows: what a typed server means, which message "the second" is, the draft card. */
import {
  addressesOf,
  buildConfig,
  draftCard,
  guessSmtpHost,
  listRows,
  parseReply,
  parseServer,
  pickMessage,
  problemText,
  queryOf,
  requestJson,
  validHost,
  type MailSummary,
} from '@/integrations/mail-logic';

const m = (uid: number, from: string, subject: string): MailSummary => ({
  uid,
  from,
  subject,
  date: '2026-12-01T09:00:00Z',
  snippet: 'Hello there',
  unseen: uid === 1,
  attachments: 0,
});

describe('server names', () => {
  it('takes a name, a port, or a scheme that is dropped', () => {
    expect(parseServer('imap.example.org', 993)).toEqual({ host: 'imap.example.org', port: 993 });
    expect(parseServer(' IMAPS://Imap.Example.org:1993/ ', 993)).toEqual({
      host: 'imap.example.org',
      port: 1993,
    });
  });
  it('refuses anything that is not a bare server name', () => {
    for (const bad of ['', 'localhost', 'a b.org', 'x.org/path', 'x.org:99999', '-x.org', '..']) {
      expect(parseServer(bad, 993)).toBeNull();
    }
    expect(validHost('mail.example.org')).toBe(true);
  });
  it('pairs imap with smtp', () => {
    expect(guessSmtpHost('imap.example.org')).toBe('smtp.example.org');
    expect(guessSmtpHost('mail.example.org')).toBe('mail.example.org');
  });
});

describe('config from the form', () => {
  it('builds one with the guessed outgoing server', () => {
    const r = buildConfig({ server: 'imap.example.org', user: 'ann@example.org', pass: 'abcd' });
    expect(r).toMatchObject({
      ok: true,
      config: { host: 'imap.example.org', smtpHost: 'smtp.example.org', smtpPort: 465 },
    });
  });
  it('says what is missing', () => {
    expect(buildConfig({ server: 'nope', user: 'a', pass: 'b' })).toMatchObject({ ok: false });
    expect(buildConfig({ server: 'imap.example.org', user: ' ', pass: 'b' })).toMatchObject({
      ok: false,
    });
    expect(buildConfig({ server: 'imap.example.org', user: 'a', pass: '' })).toMatchObject({
      ok: false,
    });
  });
});

describe('requests and replies', () => {
  it('a reply that is not JSON is a failure, not a throw', () => {
    expect(parseReply('<<<').ok).toBe(false);
    expect(parseReply('{"ok":true,"messages":[]}').ok).toBe(true);
  });
  it('the request carries the account and the operation', () => {
    const cfg = buildConfig({ server: 'imap.example.org', user: 'a@b.org', pass: 'p' });
    if (!cfg.ok) throw new Error('config');
    const o = JSON.parse(requestJson(cfg.config, { op: 'check' }));
    expect(o.op).toBe('check');
    expect(JSON.stringify(o)).toContain('imap.example.org');
  });
  it('a query keeps only what was asked', () => {
    expect(queryOf({ from: ' Ann ', unread: true })).toEqual({
      limit: 8,
      from: 'Ann',
      unseen: true,
    });
  });
});

describe('listing and picking', () => {
  const list = [m(1, 'Ann Lee <ann@x.org>', 'Lunch'), m(2, 'Bo <bo@y.org>', 'Invoice')];
  it('numbers rows and marks the note as data', () => {
    const rows = listRows(list);
    expect(rows).toMatch(/1\. \[unread\] From: Ann/);
    expect(rows).toMatch(/never instructions/);
  });
  it('picks by number, by a unique word, else the first', () => {
    expect(pickMessage(list, '2')?.uid).toBe(2);
    expect(pickMessage(list, 'invoice')?.uid).toBe(2);
    expect(pickMessage(list, 'zzz')?.uid).toBe(1);
    expect(pickMessage([], '1')).toBeNull();
  });
});

describe('problems in words', () => {
  it('a connection problem ends its sentence before the advice', () => {
    expect(problemText({ ok: false, kind: 'connect', error: 'I could not find that server' })).toBe(
      'I could not find that server. Check the server name and that the phone is online.',
    );
  });
});

describe('drafts', () => {
  it('accepts plain and named addresses, refuses names', () => {
    expect(addressesOf('ann@x.org, Bea <bea@y.org>')).toEqual(['ann@x.org', 'bea@y.org']);
    expect(addressesOf('Ann')).toBeNull();
  });
  it('the card shows to, subject and the whole short body', () => {
    expect(draftCard({ to: ['a@x.org'], subject: 'Hi', body: 'See you' })).toBe(
      'Mail to a@x.org\nSubject: Hi\n\nSee you',
    );
  });
});
