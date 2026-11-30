/**
 * Catalog lines and pure logic for three tools that follow from the app's state (decide.ts
 * offers each only while that state is there, never from the request's words):
 * - file_action: after find_on_phone found a photo or file — share, rename, move, delete, open;
 * - save_as: the chat has an answer — save it as a PDF, Word file, spreadsheet or text file;
 * - screen_text: a screenshot from the assist gesture is attached — read the screen's words out,
 *   or answer from its exact text.
 * Four more tools of the catalog can only act in a state too, and are offered the same way
 * (OFFERED_IN): repeat, stop_watching, list_watches and interpreter.
 * The handlers are file-actions.ts, save-as.ts and screen-read.ts. Tested in
 * __tests__/device-tools-test.ts.
 */
import type { ToolSpec } from './tools-logic';

export const FILE_DOS = ['share', 'rename', 'move', 'delete', 'open'] as const;
export type FileDo = (typeof FILE_DOS)[number];

export const FILE_TOOL: ToolSpec = {
  name: 'file_action',
  // The thing first, then the verbs: as "do something with the photo or file…", "Delete it from
  // my phone" after a found invoice went to delete_event (cloud bench, 29 Nov).
  desc:
    'the photo or file just found on my phone: share it, rename it, move it to another ' +
    'folder, delete it from the phone, or open it',
  kind: 'action',
  args: {
    do: { type: 'string', values: [...FILE_DOS], required: true },
    name: { type: 'string', desc: 'for rename: the new name' },
    folder: { type: 'string', desc: 'for move: the folder to move it to' },
  },
};

export const SAVE_FORMATS = ['pdf', 'word', 'spreadsheet', 'text'] as const;
export type SaveFormat = (typeof SAVE_FORMATS)[number];

export const SAVE_TOOL: ToolSpec = {
  name: 'save_as',
  desc:
    'save the last answer in this chat as a file on the phone: a PDF, a Word document, a ' +
    'spreadsheet or a text file',
  kind: 'action',
  args: {
    format: { type: 'string', values: [...SAVE_FORMATS], required: true },
    name: { type: 'string', desc: 'a short name for the file, a few words, no ending' },
  },
};

export const SCREEN_DOS = ['read_aloud', 'answer'] as const;
export type ScreenDo = (typeof SCREEN_DOS)[number];

export const SCREEN_TOOL: ToolSpec = {
  name: 'screen_text',
  desc:
    'the screenshot of my screen that comes with the request: read_aloud reads everything on ' +
    'it out loud to me; answer finds exact text on it (a number, a code, a name, an address)',
  kind: 'info',
  args: {
    do: {
      type: 'string',
      values: [...SCREEN_DOS],
      required: true,
      // In the arguments only (the sorter reads the line above): asked for the order number on
      // the page, the first reply had no "do" and the retry said read_aloud (cloud bench, 29 Nov).
      desc: 'read_aloud only when asked to read it out or aloud; answer for a question about it',
    },
  },
};

export const DEVICE_TOOLS: ToolSpec[] = [FILE_TOOL, SAVE_TOOL, SCREEN_TOOL];

/** The app state a request comes in, as far as the tools on offer go (decide.ts). */
export type DeviceState = {
  /** find_on_phone just found a photo or file. */
  found?: boolean;
  /** The chat has an answer (to save, or to say again). */
  answer?: boolean;
  /** A screenshot of the screen comes with the request. */
  screen?: boolean;
  /** A camera watch is on (focus-watch.ts). */
  watching?: boolean;
  /** The interpreter is open (interpreter.ts). */
  interpreting?: boolean;
  /** The live camera is on, its preview open (live-camera.ts): said with the request. */
  cameraOn?: boolean;
};

/**
 * Tools that can only act in a state of the app, and the state: offered only then, so a plain
 * request sees fewer lines. With repeat, both watch lines and the interpreter left out of a
 * plain request, the sorter went from 188 to 192 of 202 with the model's top word on every
 * runner (docs/BENCH.md, "Fewer tool lines"). Without the state there is nothing for them to do:
 * no answer to say again, no watch to stop or list, no interpreter to stop or change; the
 * request is then answered, as "nothing to repeat" was before.
 */
export const OFFERED_IN: Record<string, keyof DeviceState> = {
  file_action: 'found',
  save_as: 'answer',
  screen_text: 'screen',
  repeat: 'answer',
  stop_watching: 'watching',
  list_watches: 'watching',
  interpreter: 'interpreting',
};

/**
 * Who says whether a camera watch is on and the interpreter open: set by the modules that own
 * that state (focus-watch.ts, interpreter.ts) when they load, so the assistant reads it without
 * loading them. A module not loaded has nothing on.
 */
const owners: { watching?: () => boolean; interpreting?: () => boolean } = {};
export function setStateOwner(key: 'watching' | 'interpreting', read: () => boolean) {
  owners[key] = read;
}
export function ownedState(): Pick<DeviceState, 'watching' | 'interpreting'> {
  const read = (f?: () => boolean) => {
    try {
      return !!f?.();
    } catch {
      return false;
    }
  };
  return { watching: read(owners.watching), interpreting: read(owners.interpreting) };
}

/** Whether [tool] is offered in this state (other tools: always). */
export function offeredNow(tool: string, s: DeviceState): boolean {
  const need = OFFERED_IN[tool];
  return !need || !!s[need];
}

// --- Files made from answers ---

export const SAVE_KINDS: Record<SaveFormat, { ext: string; mime: string; label: string }> = {
  pdf: { ext: 'pdf', mime: 'application/pdf', label: 'PDF' },
  word: {
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    label: 'Word file',
  },
  spreadsheet: {
    ext: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    label: 'spreadsheet',
  },
  text: { ext: 'txt', mime: 'text/plain', label: 'text file' },
};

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
      .replace(/\.(pdf|docx?|xlsx?|txt|csv)$/i, '')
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
