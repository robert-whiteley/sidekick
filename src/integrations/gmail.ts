/**
 * Sends an approved email from the user's Gmail account (Gmail API, scope gmail.send only:
 * Sidekick can send but never read mail). The sign-in uses Google's Authorization API on the
 * phone (Android) or Google's OAuth page in Apple's sign-in sheet (iPhone); there is no Sidekick
 * server. Inactive until the owner's Google Cloud OAuth client for that platform is set up and its
 * id is in app.json `expo.extra.google` (ADR 0008, docs/OWNER-GOOGLE-SIGNIN.md).
 */
import { googleAvailable, googleConfigured, googleFetch } from './google';
import type { Fetch } from '@/web/net';
import { safeName } from './share-logic';
import type { EmailFields } from './types';

export { OfflineError } from './google';

export const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
/** With attachments: the raw message goes as the request body (Gmail's media upload, up to 35 MB). */
export const GMAIL_UPLOAD_URL =
  'https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media';

/** A file in a sent email; the bytes are already base64. */
export type MailFile = { name: string; mime: string; base64: string };

export function gmailConfigured(extra?: unknown, platform?: string): boolean {
  return googleConfigured(extra === undefined ? undefined : extra, platform);
}

export function gmailAvailable(): boolean {
  return googleAvailable();
}

function utf8(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64(bytes: number[]): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    s += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    s += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return s;
}

const base64url = (bytes: number[]) =>
  base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const wrap76 = (b64: string) => b64.replace(/(.{76})/g, '$1\r\n');

function subjectHeader(subject: string): string {
  return /^[\x20-\x7e]*$/.test(subject) ? subject : `=?UTF-8?B?${base64(utf8(subject))}?=`;
}

/** RFC 2822 message, UTF-8 (the text as one part, or with [files] as multipart/mixed). */
export function mimeEmail(
  to: string,
  subject: string,
  body: string,
  files: MailFile[] = [],
  boundary = `sk${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`,
): string {
  if (/[\r\n]/.test(to) || /[\r\n]/.test(subject)) throw new Error('Bad header');
  const head = [`To: ${to}`, `Subject: ${subjectHeader(subject)}`, 'MIME-Version: 1.0'];
  const text = [
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(base64(utf8(body))),
  ];
  if (!files.length) return [...head, ...text].join('\r\n');
  const parts = [`--${boundary}`, ...text];
  for (const f of files) {
    const name = safeName(f.name);
    const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    const mime = /^[a-z]+\/[a-z0-9.+-]+$/i.test(f.mime) ? f.mime : 'application/octet-stream';
    parts.push(
      `--${boundary}`,
      `Content-Type: ${mime}; name="${ascii}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      '',
      wrap76(f.base64),
    );
  }
  parts.push(`--${boundary}--`, '');
  return [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, '', ...parts].join(
    '\r\n',
  );
}

/** The message as the Gmail API's base64url `raw` field. */
export function rawEmail(
  to: string,
  subject: string,
  body: string,
  files: MailFile[] = [],
): string {
  return base64url(utf8(mimeEmail(to, subject, body, files)));
}

/** The file bytes, read when the email is sent (replaceable in tests). */
export type FileReader = (path: string) => Promise<string>;
const readBase64: FileReader = async (path) => {
  // Loaded here, when a file is read: most callers never need the file system module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  return new File(path.startsWith('file:') ? path : `file://${path}`).base64();
};

/** Sends; throws OfflineError when there is no connection (the caller queues it). */
export async function sendGmail(
  f: EmailFields,
  fetchImpl?: Fetch,
  read: FileReader = readBase64,
): Promise<void> {
  if (!gmailAvailable()) throw new Error('Gmail sending is not set up on this phone');
  if (!f.to) throw new Error('No email address');
  const items = f.attachments ?? [];
  if (!items.length) {
    const res = await googleFetch(
      'gmail',
      GMAIL_SEND_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: rawEmail(f.to, f.subject, f.body) }),
      },
      fetchImpl,
    );
    if (!res.ok) throw new Error(`Gmail refused the email (${res.status})`);
    return;
  }
  // Exactly the files on the card, read now; a file that is gone stops the email.
  const files: MailFile[] = [];
  for (const i of items) {
    let b64: string;
    try {
      b64 = await read(i.path);
    } catch {
      throw new Error(`I couldn't read "${i.name}" to attach it`);
    }
    files.push({ name: i.name, mime: i.mime, base64: b64 });
  }
  const res = await googleFetch(
    'gmail',
    GMAIL_UPLOAD_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'message/rfc822' },
      body: mimeEmail(f.to, f.subject, f.body, files),
    },
    fetchImpl,
  );
  if (!res.ok) throw new Error(`Gmail refused the email (${res.status})`);
}
