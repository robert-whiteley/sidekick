/**
 * The user's own mailbox over IMAP and SMTP (opt-in: Settings → Connections → Mail). The server
 * names, user name and app password are typed there and kept in the phone's secure keystore
 * (expo-secure-store), never in the settings file, exports, backups or the log. This file opens
 * no connection: it hands one JSON request to the phone's mail code (SidekickNative.mailRun,
 * modules/sidekick-native/.../mail/Mail.kt), which dials the one host the user typed, encrypted,
 * for the length of the call. Android only (an iPhone has no such module yet).
 * Checked by __tests__/no-network-test.ts and __tests__/mail-test.ts.
 */
import SidekickNative from '../../modules/sidekick-native';

import {
  type MailConfig,
  type MailMessage,
  type MailQuery,
  type MailReply,
  type MailRequest,
  type MailSummary,
  parseReply,
  requestJson,
} from './mail-logic';

const KEY = 'sidekick.mail';

type Secure = {
  getItemAsync(k: string): Promise<string | null>;
  setItemAsync(k: string, v: string): Promise<void>;
  deleteItemAsync(k: string): Promise<void>;
};
let secure: Secure | null = null;
function keystore(): Secure {
  // Loaded on use: logic tests have no keystore.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  secure ??= require('expo-secure-store') as Secure;
  return secure;
}

type Run = (request: string) => Promise<string>;
let run: Run | null = null;

/** Tests: an in-memory keystore and a fake mail code. */
export function setMailDeps(d: { secure?: Secure | null; run?: Run | null }) {
  if (d.secure !== undefined) secure = d.secure;
  if (d.run !== undefined) run = d.run;
  cached = undefined;
}

/** Whether this phone has the mail code (Android). */
export function mailAvailable(): boolean {
  return !!run || !!SidekickNative.mailRun;
}

let cached: MailConfig | null | undefined;

/** The saved mailbox, or null when none was entered. */
export async function mailConfig(): Promise<MailConfig | null> {
  if (cached !== undefined) return cached;
  try {
    const raw = await keystore().getItemAsync(KEY);
    const o = raw ? (JSON.parse(raw) as Partial<MailConfig>) : null;
    cached =
      o?.host && o.user && o.pass
        ? {
            host: o.host,
            port: o.port ?? 993,
            user: o.user,
            pass: o.pass,
            smtpHost: o.smtpHost ?? o.host,
            smtpPort: o.smtpPort ?? 465,
            from: o.from ?? o.user,
          }
        : null;
  } catch {
    cached = null;
  }
  return cached;
}

export async function saveMail(cfg: MailConfig): Promise<void> {
  cached = cfg;
  await keystore().setItemAsync(KEY, JSON.stringify(cfg));
}

export async function forgetMail(): Promise<void> {
  cached = null;
  await keystore()
    .deleteItemAsync(KEY)
    .catch(() => {});
}

/** One request to the mailbox [cfg]; a failure is a reply with ok false, never a throw. */
export async function mailCall(cfg: MailConfig, r: MailRequest): Promise<MailReply> {
  const send = run ?? SidekickNative.mailRun?.bind(SidekickNative);
  if (!send) return { ok: false, kind: 'refused', error: 'Mail is not available on this phone.' };
  try {
    return parseReply(await send(requestJson(cfg, r)));
  } catch {
    // The text of the error could hold the request: say only that it failed.
    return { ok: false, kind: 'connect', error: 'The connection to the server failed.' };
  }
}

/** Whether the typed settings sign in; the reason when not. */
export const checkMail = (cfg: MailConfig) => mailCall(cfg, { op: 'check' });

export async function searchMail(
  cfg: MailConfig,
  query: MailQuery,
): Promise<{ ok: true; list: MailSummary[] } | Extract<MailReply, { ok: false }>> {
  const r = await mailCall(cfg, { op: 'search', query });
  return r.ok ? { ok: true, list: Array.isArray(r.messages) ? r.messages : [] } : r;
}

export async function readMail(
  cfg: MailConfig,
  uid: number,
): Promise<{ ok: true; message: MailMessage | null } | Extract<MailReply, { ok: false }>> {
  const r = await mailCall(cfg, { op: 'read', uid });
  return r.ok ? { ok: true, message: r.message ?? null } : r;
}
