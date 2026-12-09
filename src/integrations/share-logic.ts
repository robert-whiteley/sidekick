/**
 * Sending photos and files to other people through other apps (pure; share.ts runs it).
 *
 * What may go: only what the person gave with this request (the photo or file in the composer),
 * what the last find_on_phone found, the last photo taken in Sidekick, or what they pick
 * themselves in the phone's own picker (`resolveAttach`, share.ts). The model chooses one of
 * those four words; it never names a path, so it cannot pull in other photos.
 *
 * Who receives it is the part no app can check once the files are handed over, so the card says
 * who chooses (`routeNote`): Sidekick sending from Gmail (the card's address is the one used), a
 * compose screen opened with the address filled in (the person taps Send there), another app's
 * share screen (the person picks the chat there), or the phone's share sheet (app and person
 * both picked there). A photo is never sent by a countdown, a read-back or "instant" sending.
 */

export type ShareSource = 'sent' | 'attached' | 'found' | 'last' | 'picked';

export type ShareItem = {
  kind: 'photo' | 'file';
  /** What the card and the other app show. */
  name: string;
  /** A copy in the app's share folder (no file:// prefix). */
  path: string;
  mime: string;
  bytes: number;
  source: ShareSource;
};

/** The words the model picks from (the `attach` argument of message and email). */
export const ATTACH_CHOICES = ['this', 'found', 'last', 'pick'] as const;
export type AttachChoice = (typeof ATTACH_CHOICES)[number];
/**
 * Not a word the model picks (it is not in ATTACH_CHOICES, so no prompt names it): a compound
 * request's plan (agent-run.ts) sets it after the arguments are filled, for the photos and files
 * its own earlier steps found on the phone. Never a path the model wrote.
 */
export const GATHERED = 'gathered';
export const isAttachChoice = (v: unknown): v is AttachChoice =>
  (ATTACH_CHOICES as readonly string[]).includes(v as string);

/** More than this is not handed to one other app. */
export const SHARE_MAX_ITEMS = 10;
/** Sidekick sends from Gmail only up to this much (the files, before base64 makes them bigger). */
export const GMAIL_ATTACH_MAX_BYTES = 10_000_000;
/** More than this in one hand-over is refused. */
export const SHARE_MAX_BYTES = 100_000_000;

/** How the files reach the other person. */
export type ShareRoute =
  /** Sidekick sends from Gmail: the card's address is the one used. */
  | 'send'
  /** A compose screen opens with the recipient filled in; the person taps Send there. */
  | 'prefilled'
  /** The other app's share screen opens; the person picks the chat there. */
  | 'app'
  /** The phone's share sheet opens; the person picks the app and the chat there. */
  | 'sheet';

export type ShareEnv = {
  platform: 'android' | 'ios';
  /** Gmail sending is set up and on (gmail.ts, the email switch). */
  gmail: boolean;
  /** iPhone: the Messages / Mail compose screens can send (canSendText / canSendMail). */
  canText?: boolean;
  canMail?: boolean;
};

export type MessageShare = { app: string; to: string | null };

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  '3gp': 'video/3gpp',
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
};

export const extOf = (name: string): string =>
  /\.([A-Za-z0-9]{1,5})$/.exec(name)?.[1].toLowerCase() ?? '';

/** The type of a file from its name; unknown endings go as plain bytes. */
export function mimeFor(name: string, given?: string | null): string {
  if (given && /^[a-z]+\/[a-z0-9.+-]+$/i.test(given) && given !== 'application/octet-stream')
    return given.toLowerCase();
  return MIME[extOf(name)] ?? 'application/octet-stream';
}

export const isImageMime = (m: string) => m.startsWith('image/') || m.startsWith('video/');

/** A name that is safe as a file name in the share folder and in a mail header. */
export function safeName(name: string, fallback = 'file'): string {
  const clean = name
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return clean && clean !== '.' && clean !== '..' ? clean : fallback;
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)} MB`;
}

export const totalBytes = (items: ShareItem[]) => items.reduce((n, i) => n + i.bytes, 0);

/** "2 photos and 1 file", for the card and the reply. */
export function countLabel(items: ShareItem[]): string {
  const photos = items.filter((i) => i.kind === 'photo').length;
  const files = items.length - photos;
  const parts = [
    photos ? `${photos} photo${photos === 1 ? '' : 's'}` : '',
    files ? `${files} file${files === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  return parts.join(' and ');
}

/** One line per attachment, exactly what goes: name and size. */
export function attachLines(items: ShareItem[]): string[] {
  return items.map((i) => `${i.name} (${sizeLabel(i.bytes)})`);
}

/** The app that is handed the files, by its message app word. */
const PEOPLE_APPS = ['whatsapp', 'telegram', 'signal'];

/**
 * How a message with attachments is handed over. Texts and pictures to a number go through the
 * Messages compose screen on the iPhone (the number is filled in by the app's own API). On
 * Android no part of "text with a picture" can fill in the number for certain, so the person
 * confirms it in the app that opens.
 */
export function messageRoute(f: MessageShare, env: ShareEnv): ShareRoute {
  if (env.platform === 'ios') {
    if (f.app === 'sms' && f.to && env.canText !== false) return 'prefilled';
    if (f.app === 'auto' && f.to && env.canText !== false) return 'prefilled';
    return PEOPLE_APPS.includes(f.app) ? 'app' : 'sheet';
  }
  if (PEOPLE_APPS.includes(f.app) || f.app === 'sms') return 'app';
  return 'sheet';
}

/**
 * Email with attachments: sent by Sidekick from Gmail when that is set up and the files fit,
 * else the phone's mail app opens with the address and the files filled in.
 */
export function emailRoute(items: ShareItem[], env: ShareEnv): ShareRoute {
  if (env.gmail && totalBytes(items) <= GMAIL_ATTACH_MAX_BYTES) return 'send';
  if (env.platform === 'ios' && env.canMail === false) return 'sheet';
  return 'prefilled';
}

const APP_NAME: Record<string, string> = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  signal: 'Signal',
  sms: 'Messages',
  auto: 'Messages',
};

/**
 * What the card says about who receives the files and who chooses. The person must be able to
 * read exactly what Sidekick does and does not control.
 */
export function routeNote(
  kind: 'message' | 'email',
  route: ShareRoute,
  f: { app?: string; to: string | null; name: string },
  items: ShareItem[],
): string {
  const what = countLabel(items);
  const who = f.to ? `${f.name} (${f.to})` : f.name;
  switch (route) {
    case 'send':
      return `Sidekick sends this ${kind === 'email' ? 'email' : 'message'} from your Gmail to ${who} with ${what}. Nothing else is attached.`;
    case 'prefilled':
      return kind === 'email'
        ? `Opens your email app addressed to ${who} with ${what}. You tap Send there.`
        : `Opens Messages addressed to ${who} with ${what}. You tap Send there.`;
    case 'app': {
      const app = APP_NAME[f.app ?? ''] ?? 'the app';
      return `Opens ${app} with ${what}. You choose who gets it there (not ${f.name} for certain): Sidekick can't check it.`;
    }
    case 'sheet':
      return `Opens your phone's share sheet with ${what}. You choose the app and the person there, so ${f.name} is not set: Sidekick can't check it.`;
  }
}

/** Why a set of files can't go, or null. */
export function attachRefusal(items: ShareItem[]): string | null {
  if (!items.length) return 'There is nothing to attach.';
  if (items.length > SHARE_MAX_ITEMS) return `I can send up to ${SHARE_MAX_ITEMS} files at once.`;
  if (items.some((i) => i.bytes <= 0)) return 'One of the files is empty or could not be read.';
  if (totalBytes(items) > SHARE_MAX_BYTES) return 'These files are too big to send in one go.';
  return null;
}

/** What to say when there is nothing for [choice] to mean. */
export function noAttachText(choice: AttachChoice): string {
  switch (choice) {
    case 'this':
      return 'There is no photo or file with your request. Attach one, or ask me to find it first.';
    case 'found':
      return 'Which photo or file? Ask me to find it first, then I can send it.';
    case 'last':
      return "I haven't taken a photo in Sidekick to send.";
    case 'pick':
      return 'No photo or file was chosen, so nothing is ready to send.';
  }
}
