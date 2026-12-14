/** The saved mailbox lives in the keystore, and calls go through one JSON request. */
import {
  checkMail,
  forgetMail,
  mailConfig,
  readMail,
  saveMail,
  searchMail,
  setMailDeps,
} from '@/integrations/mail';
import type { MailConfig } from '@/integrations/mail-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const cfg: MailConfig = {
  host: 'imap.example.org',
  port: 993,
  user: 'ann@example.org',
  pass: 'app-password',
  smtpHost: 'smtp.example.org',
  smtpPort: 465,
  from: 'ann@example.org',
};
const store = new Map<string, string>();
const secure = {
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  deleteItemAsync: async (k: string) => void store.delete(k),
};
const sent: string[] = [];

beforeEach(() => {
  store.clear();
  sent.length = 0;
  setMailDeps({
    secure,
    run: async (req) => {
      sent.push(req);
      const o = JSON.parse(req);
      if (o.op === 'search')
        return JSON.stringify({ ok: true, messages: [{ uid: 5, from: 'a', subject: 's' }] });
      if (o.op === 'read') return JSON.stringify({ ok: true, message: { uid: o.uid, body: 'x' } });
      return JSON.stringify({ ok: true });
    },
  });
});

it('saves, reads back and forgets the account in the keystore only', async () => {
  expect(await mailConfig()).toBeNull();
  await saveMail(cfg);
  expect([...store.keys()]).toEqual(['sidekick.mail']);
  setMailDeps({}); // drop the cache
  expect(await mailConfig()).toEqual(cfg);
  await forgetMail();
  expect(store.size).toBe(0);
  expect(await mailConfig()).toBeNull();
});

it('search and read make one request each', async () => {
  const s = await searchMail(cfg, { limit: 3 });
  expect(s.ok && s.list[0].uid).toBe(5);
  const r = await readMail(cfg, 5);
  expect(r.ok && r.message?.uid).toBe(5);
  expect(sent).toHaveLength(2);
  expect((await checkMail(cfg)).ok).toBe(true);
});

it('a failing connection is a reply that leaves the password out', async () => {
  setMailDeps({
    run: async (req) => {
      throw new Error(`boom ${req}`);
    },
  });
  const r = await checkMail(cfg);
  expect(r.ok).toBe(false);
  expect(JSON.stringify(r)).not.toContain('app-password');
});
