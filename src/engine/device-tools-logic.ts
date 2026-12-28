/**
 * Catalog lines and pure logic for the tools that follow from the app's state (decide.ts
 * offers each only while that state is there, never from the request's words):
 * - file_action: after find_on_phone found a photo or file — share, rename, move, delete, open;
 * - save_as: make a file (src/files/make-file.ts lists the kinds) from the chat's last answer,
 *   from new content written for it, or from what is attached; always offered;
 * - screen_text: a screenshot from the assist gesture is attached, or the screen-text service is
 *   on (screen-service.ts) — read the screen's words out, answer from its exact text, list what
 *   can be acted on (dates, addresses, tracking and phone numbers), or draft a reply;
 * - name_voice: meeting notes were just shown with an unnamed voice — say who it is.
 * The handlers are file-actions.ts, save-as.ts and screen-read.ts. Tested in
 * __tests__/device-tools-test.ts.
 */
import { READING_DOS } from './reading-now';
import { CHART_KINDS } from '@/files/chart';
import { SAVE_EXTS, SAVE_FORMATS, SAVE_KINDS, type SaveFormat } from '@/files/make-file';

import { MAIL_DOS } from '@/integrations/mail-logic';

import type { ToolSpec } from './tools-logic';

export { SAVE_FORMATS, SAVE_KINDS, type SaveFormat };

export const FILE_DOS = [
  'share',
  'rename',
  'move',
  'delete',
  'open',
  'favourite',
  'album',
] as const;
export type FileDo = (typeof FILE_DOS)[number];

export const FILE_TOOL: ToolSpec = {
  name: 'file_action',
  // The thing first, then the verbs: as "do something with the photo or file…", "Delete it from
  // my phone" after a found invoice went to delete_event (cloud bench, 29 Nov).
  desc:
    'the photo or file just found on my phone: share it, rename it, move it to another ' +
    'folder or album, favourite it, delete it from the phone, or open it',
  kind: 'action',
  args: {
    do: { type: 'string', values: [...FILE_DOS], required: true },
    name: { type: 'string', desc: 'for rename: the new name' },
    folder: { type: 'string', desc: 'for move or album: the folder or album name' },
  },
};

/**
 * Where a made file's content comes from, chosen by the model: the chat's last answer as it
 * stands, new content written for the file (from the request, the chat and anything attached),
 * or the attached file itself in another format.
 */
export const SAVE_CONTENTS = ['last_answer', 'new', 'attached'] as const;
export type SaveContent = (typeof SAVE_CONTENTS)[number];

export const SAVE_TOOL: ToolSpec = {
  name: 'save_as',
  desc:
    'make a file: spreadsheet, slides, PDF, Word, calendar file, JSON, zip or another kind, ' +
    'written now or from the last answer; not keeping something to find later',
  kind: 'action',
  args: {
    format: { type: 'string', values: [...SAVE_FORMATS], required: true },
    content: {
      type: 'string',
      values: [...SAVE_CONTENTS],
      // Required, so the model says where the content comes from: left out, it was a guess
      // (fill bench, 5 Dec: 7 of 13 save_as cases left it out).
      required: true,
      desc:
        'last_answer: the answer just given, as it is; new: content written now for this ' +
        'request; attached: the attached file or photos themselves in another format',
    },
    name: { type: 'string', desc: 'a short name for the file, a few words, no ending' },
    inside: { type: 'string', desc: 'for zip: the formats to put in it, comma-separated' },
    chart: { type: 'string', values: [...CHART_KINDS], desc: 'for chart: its kind' },
  },
};

export const SCREEN_DOS = ['read_aloud', 'answer', 'extract', 'reply'] as const;
export type ScreenDo = (typeof SCREEN_DOS)[number];

export const SCREEN_TOOL: ToolSpec = {
  name: 'screen_text',
  desc:
    'my screen (screenshot or app in front): read_aloud reads it out; ' +
    'answer finds text, summarises, translates; extract lists dates, addresses, ' +
    'tracking, phone numbers; reply drafts a reply',
  // With the screen readable, a request to put off one app's notifications was read as about the
  // app on it (snooze bench, 22 Dec).
  limits: {
    cannot: 'mute, put off or clear notifications, or say what I missed',
    instead: 'missed',
  },
  kind: 'info',
  args: {
    do: {
      type: 'string',
      values: [...SCREEN_DOS],
      required: true,
      // In the arguments only (the sorter reads the line above): asked for the order number on
      // the page, the first reply had no "do" and the retry said read_aloud (cloud bench, 29 Nov).
      // Phone, 15 Dec: asked for a summary of the screen, extract made an event card from a date
      // on it. extract is for pulling things out to act on; anything else asked about it is answer.
      desc: 'read_aloud only if asked to read it out; extract only to pull out its dates, addresses or numbers to act on; reply to write a reply; else answer (a summary, a question, a translation)',
    },
  },
};

/**
 * Meeting notes were just shown with a voice that has no name yet (meeting-notes.ts): "Person 2
 * is Sam" names it. Read with the request only in that state (decide-logic.ts TURN_TOOLS).
 */
export const VOICE_TOOL: ToolSpec = {
  name: 'name_voice',
  desc: 'say who an unnamed voice in the meeting notes just shown is (like Person 2)',
  kind: 'action',
  args: {
    voice: { type: 'string', desc: 'its label in the notes, like Person 2', required: true },
    name: { type: 'string', desc: 'the person’s name', required: true },
  },
};

/**
 * A receipt in the photo (or photos) sent with the request becomes a row of a sheet the user
 * names. Offered only with a photo (decide.ts), read with the request like edit_photo; the rows
 * wait on a card (receipts.ts).
 */
export const RECEIPT_TOOL: ToolSpec = {
  name: 'receipt_rows',
  desc: 'when I ask to add, put or log the receipt in the photo in a spreadsheet of mine: its date, shop, items and total become a row (not a question about it, not a new file)',
  kind: 'action',
  args: {
    sheet: {
      type: 'string',
      desc: 'the spreadsheet to add to, as named (like expenses); empty if none is named',
    },
  },
};

/**
 * My own mailbox (IMAP and SMTP, Settings → Connections → Mail): the newest mail, a search,
 * one message to read, or a draft to write. Offered only when a mailbox is connected (decide.ts)
 * and read with the request, like edit_photo; nothing is sent or saved until a card is tapped
 * (mailbox-tool.ts).
 */
export const MAIL_TOOL: ToolSpec = {
  name: 'mailbox',
  desc: 'my own email inbox (mail, not texts): read the newest or unread email, search it, read one email, or write an email draft (not sending now)',
  kind: 'action',
  args: {
    do: {
      type: 'string',
      values: [...MAIL_DOS],
      required: true,
      desc: 'recent: the newest or unread mail; search: mail from someone or about something; read: one message; compose: write mail for me to confirm',
    },
    from: { type: 'string', desc: 'for recent, search: the sender, a name or address' },
    about: { type: 'string', desc: 'for search: words to look for in the mail' },
    unread: { type: 'boolean', desc: 'true to list only unread mail' },
    since: { type: 'datetime', desc: 'only mail since this time' },
    which: {
      type: 'string',
      desc: 'for read: its number in the list just shown, or words from its sender or subject',
    },
    to: { type: 'string', desc: 'for compose: who it is to, a name or an address' },
    subject: { type: 'string', desc: 'for compose: the subject' },
    body: { type: 'string', desc: 'for compose: the mail itself, written for me to send' },
  },
};

/**
 * A text is being read aloud in parts (read-aloud.ts, reading-now.ts): pause it, go on, the next
 * or previous part, the same part again, or stop. Offered only while one is read or paused
 * (OFFERED_IN), read with the request (decide-logic.ts TURN_TOOLS); the buttons under the chat do
 * the same.
 */
export const READING_TOOL: ToolSpec = {
  name: 'reading',
  desc: 'what you are reading aloud now: pause, go on, next or previous part, again, or stop (not music)',
  kind: 'action',
  args: {
    do: {
      type: 'string',
      values: [...READING_DOS],
      required: true,
      desc: 'resume to go on after a pause; again for the same part once more',
    },
  },
};

export const DEVICE_TOOLS: ToolSpec[] = [
  FILE_TOOL,
  SAVE_TOOL,
  SCREEN_TOOL,
  VOICE_TOOL,
  RECEIPT_TOOL,
  MAIL_TOOL,
  READING_TOOL,
];

/** The app state a request comes in, as far as the tools on offer go (decide.ts). */
export type DeviceState = {
  /** find_on_phone just found a photo or file. */
  found?: boolean;
  /** The chat has an answer (to save, or to say again). */
  answer?: boolean;
  /** The screen can be read: a screenshot comes with the request, or the screen-text service is on. */
  screen?: boolean;
  /** Meeting notes just shown have a voice without a name. */
  voices?: boolean;
  /**
   * The live camera is on (live-camera.ts) or the Ask screen's camera preview is open
   * (camera-preview.ts), now: said with the request. Never for a picture only kept from it.
   */
  cameraOn?: boolean;
  /**
   * The chat's last exchange was about a picture that is still kept: a reply to it that picks a
   * camera tool is about that picture (look-gate-logic.ts asks nothing then).
   */
  pictureChat?: boolean;
  /** The chat's last exchange was answered from the live camera's view of that moment. */
  viewChat?: boolean;
  /**
   * The camera's memory holds pictures: a request about something seen is looked up in them,
   * whatever it was sorted to (look-gate-logic.ts SEEN_MISSED).
   */
  seen?: boolean;
  /** With the live camera on: the line telling the text read from its newest view (viewLine, camera-view.ts), if any. */
  view?: string;
  /** What the captions screen heard lately (captionsContext), if anything. */
  captions?: string;
  /** A photo comes with the request (decide.ts fills it in). */
  photo?: boolean;
  /** A mailbox is connected (decide.ts fills it in). */
  mail?: boolean;
  /** A text is being read aloud in parts now, or is paused (reading-now.ts). */
  reading?: boolean;
};

/**
 * The tools that can only act in a state of the app, and the state. Tools whose handler says
 * what is wrong (repeat: "nothing to repeat"; the interpreter: "isn't open"; the watch tools)
 * are always offered instead: the emulator flow interpreter_closed checks that reply.
 */
export const OFFERED_IN: Record<string, keyof DeviceState> = {
  file_action: 'found',
  screen_text: 'screen',
  name_voice: 'voices',
  receipt_rows: 'photo',
  mailbox: 'mail',
  reading: 'reading',
};

/** Whether [tool] is offered in this state (other tools: always). */
export function offeredNow(tool: string, s: DeviceState): boolean {
  const need = OFFERED_IN[tool];
  return !need || !!s[need];
}

// --- Files made from answers ---

/**
 * A safe file name from the model's words (or the answer's first words when it gave none):
 * characters no file system refuses, no path parts, no ending of its own, at most 60 characters.
 */
export function safeFileName(given: string, fallbackText: string, ext: string): string {
  const tidy = (t: string) =>
    t
      .normalize('NFC')
      .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ')
      .replace(/\.{2,}/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[.\s]+/, '')
      .trim()
      .replace(new RegExp(`\\.(${SAVE_EXTS.join('|')})$`, 'i'), '')
      .slice(0, 60)
      .trim();
  const firstLine = fallbackText.split('\n').find((l) => l.trim()) ?? '';
  const base =
    tidy(given) ||
    tidy(
      firstLine
        .replace(/^[#>*\-\s]+/, '')
        .split(/\s+/)
        .slice(0, 6)
        .join(' '),
    ) ||
    'Sidekick answer';
  return `${base}.${ext}`;
}

// --- Acting on a found file ---

/** The photo or file an action is about (found-item.ts keeps the last one found). */
export type FoundItem = {
  kind: 'photo' | 'file';
  /** A Photos-library id, or the document's address in a folder the user allowed. */
  ref: string;
  /** Its name as shown to the user. */
  name: string;
  /** From the Photos library (not a file in a chosen folder). */
  library: boolean;
  at: number;
};

/** A new name keeps the old ending when the model gave none ("holiday" → "holiday.jpg"). */
export function renamedTo(oldName: string, given: string): string | null {
  const clean = given
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ')
    .replace(/\.{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .trim();
  if (!clean) return null;
  const oldExt = /\.[A-Za-z0-9]{1,8}$/.exec(oldName)?.[0] ?? '';
  const hasExt = /\.[A-Za-z0-9]{1,8}$/.test(clean);
  return (hasExt ? clean : `${clean}${oldExt}`).slice(0, 120);
}

export type Folder = { uri: string; label: string };

/**
 * The allowed folder the model's words name: its label, or the label's last part, whatever the
 * case. Null when none or more than one fits (the reply then lists the folders to choose from).
 */
export function pickFolder(folders: Folder[], said: string): Folder | null {
  const want = said.trim().toLowerCase();
  if (!want) return null;
  const last = (l: string) => l.split('/').filter(Boolean).at(-1)?.toLowerCase() ?? '';
  const exact = folders.filter((f) => f.label.toLowerCase() === want);
  if (exact.length === 1) return exact[0];
  const tail = folders.filter((f) => last(f.label) === want);
  if (tail.length === 1) return tail[0];
  const inside = folders.filter(
    (f) =>
      f.label.toLowerCase().includes(want) || (!!last(f.label) && want.includes(last(f.label))),
  );
  return inside.length === 1 ? inside[0] : null;
}

const quoted = (name: string) => `“${name}”`;

/** The confirmation card of a delete or move: exactly which file, and what happens to it. */
export function fileCard(
  item: FoundItem,
  act: 'delete' | 'move',
  folderLabel = '',
): { text: string; button: string } {
  const what = item.kind === 'photo' ? 'the photo' : 'the file';
  if (act === 'delete')
    return {
      text:
        `Delete 1 ${item.kind === 'photo' ? 'photo' : 'file'} from your phone: ` +
        `${quoted(item.name)}. This can't be undone here.`,
      button: 'Delete',
    };
  return {
    text: `Move ${what} ${quoted(item.name)} to the folder ${quoted(folderLabel)}.`,
    button: 'Move',
  };
}
