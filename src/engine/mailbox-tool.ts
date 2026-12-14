/**
 * The mailbox tool: the user's own mail (Settings → Connections → Mail) read, searched and
 * drafted by request. Mail is read from the user's own server (integrations/mail.ts) and handed
 * to the model as data rows; a draft is a card with exactly what goes and to whom, and nothing is
 * sent or saved to the mailbox until Send or Save to Drafts is tapped. Never from a routine
 * (tools-logic.ts), and never sent by itself. Tested in __tests__/mailbox-tool-test.ts.
 */
import { Platform } from 'react-native';

import { findContacts } from '@/integrations/contacts';
import {
  addressesOf,
  draftCard,
  listRows,
  type MailDraft,
  type MailSummary,
  messageRows,
  pickMessage,
  problemText,
  queryOf,
} from '@/integrations/mail-logic';
import { mailCall, mailConfig, readMail, searchMail } from '@/integrations/mail';
import { parseWhen } from '@/memory/followup-logic';

import { record } from './activity';
import { APPROVE_ARM_MS, APPROVE_EXPIRES_MS, notices } from './notices';
import type { RouteOutcome } from './tools';

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const LINK = { label: 'Open Mail settings', href: '/settings/connections/mail' };
const say = (text: string, link?: { label: string; href: string }): RouteOutcome => ({
  kind: 'reply',
  text,
  ...(link ? { link } : {}),
});

/** The messages last listed, so "read the second one" has something to mean. */
let lastList: MailSummary[] = [];

/** A new chat forgets the list. */
export function forgetMailList() {
  lastList = [];
}

export async function mailboxTool(a: Record<string, unknown>, now: Date): Promise<RouteOutcome> {
  if (Platform.OS !== 'android')
    return say(
      'Mail is on Android only for now: an iPhone has no mail connection in Sidekick yet.',
    );
  const cfg = await mailConfig();
  if (!cfg)
    return say(
      'No mailbox is connected. Add your mail server, user name and an app password in Settings → Connections → Mail.',
      LINK,
    );
  const doing = str(a.do) || 'recent';
  if (doing === 'compose') return draft(a);

  if (doing === 'read') {
    if (!lastList.length) {
      const first = await searchMail(cfg, queryOf({}));
      if (!first.ok) return say(problemText(first), LINK);
      lastList = first.list;
    }
    const pick = pickMessage(lastList, str(a.which));
    if (!pick) return say('There is no mail to read.');
    const r = await readMail(cfg, pick.uid);
    if (!r.ok) return say(problemText(r), LINK);
    if (!r.message) return say('That message is no longer in the mailbox.');
    return { kind: 'answer', data: messageRows(r.message) };
  }

  const since = str(a.since) ? parseWhen(str(a.since), now) : null;
  const r = await searchMail(
    cfg,
    queryOf({
      from: str(a.from),
      about: doing === 'search' ? str(a.about) : '',
      unread: a.unread === true,
      sinceMs: since?.at,
    }),
  );
  if (!r.ok) return say(problemText(r), LINK);
  lastList = r.list;
  return { kind: 'answer', data: listRows(r.list) };
}

/** A draft: the card first; Send and Save to Drafts happen only on a tap. */
async function draft(a: Record<string, unknown>): Promise<RouteOutcome> {
  const cfg = (await mailConfig())!;
  const who = str(a.to);
  if (!who) return say('Who is the mail to?');
  let to = addressesOf(who);
  if (!to) {
    const found = await findContacts(who).catch(() => []);
    const email = found.length === 1 ? found[0].emails[0] : undefined;
    if (!email)
      return say(
        found.length > 1
          ? `More than one contact fits “${who}”. Say which, or give me the email address.`
          : `I have no email address for “${who}”. Give me the address.`,
      );
    to = [email];
  }
  const body = str(a.body);
  if (!body) return say('What should the mail say?');
  const d: MailDraft = { to, subject: str(a.subject), body };
  const key = `mail-draft:${Date.now()}`;
  const now = Date.now();
  const done = (text: string, ok: boolean, tool: string) => {
    notices.post({ key: `${key}:done`, kind: 'info', text });
    record({
      tool,
      kind: 'email',
      app: 'Mail',
      item: `${d.subject || '(no subject)'} to ${to!.join(', ')}`,
      open: null,
      status: ok ? 'done' : 'failed',
      note: text,
      by: 'sidekick',
    });
  };
  notices.post(
    {
      key,
      kind: 'decision',
      text: draftCard(d),
      actions: [
        { label: 'Send', id: 'send' },
        { label: 'Save to Drafts', id: 'draft' },
      ],
      armAt: now + APPROVE_ARM_MS,
      expiresAt: now + APPROVE_EXPIRES_MS,
      at: now,
    },
    (id) => {
      void (async () => {
        const r = await mailCall(cfg, { op: id === 'send' ? 'send' : 'draft', draft: d });
        if (!r.ok) return done(problemText(r), false, 'mailbox');
        done(
          id === 'send'
            ? `Sent to ${d.to.join(', ')}.`
            : `Saved in your Drafts folder${r.folder ? ` (${r.folder})` : ''}. It has not been sent.`,
          true,
          'mailbox',
        );
      })();
    },
  );
  return say(
    `Here is the mail for you to check. Tap Send to send it, or Save to Drafts to keep it unsent in your mailbox.`,
  );
}
