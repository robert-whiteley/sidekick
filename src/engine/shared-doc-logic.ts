/**
 * Things shared into Sidekick to ask about (share-in.ts): PDFs, text documents, recordings, web
 * pages and text selected in another app. The decisions that don't touch the phone: what kind a
 * share is, how a long text is cut to fit the model, the (small) prompts, and who said what in a
 * recording. Pure; tested in __tests__/shared-doc-test.ts.
 */
import { extForMime, extOf, type FileType } from '@/files/kinds';
import type { Sheet } from '@/files/sheet';
import {
  combinePrompt,
  lookupPassages,
  notesPrompt,
  NOTHING_FOUND,
  READ_LIMITS,
  readParts,
  usefulNotes,
  wholePrompt,
} from './long-read-logic';
import {
  cosine,
  NEW_VOICE_MIN_MS,
  SAME_VOICE,
  SHORT_CLIP_MARGIN,
  SHORT_CLIP_SIM,
} from '@/memory/voices';

export type AttachmentKind =
  | 'pdf'
  | 'text'
  | 'sheet'
  | 'audio'
  | 'video'
  | 'image'
  | 'file'
  | 'page'
  | 'selection'
  /** Several photos and files sent with one request, read as one. */
  | 'set';

/** What the next questions are about, shown above the composer until it is closed. */
export type Attachment = {
  kind: AttachmentKind;
  /** File name, page title or "Selected text". */
  name: string;
  at: number;
  /** The text to answer from (a recording's transcript once it is read). */
  text?: string;
  /** Pages or parts left out because the file was too long. */
  partial?: boolean;
  /** A PDF's real page count (the PDF reader's), and how many of its first pages were read. */
  pages?: number;
  pagesRead?: number;
  /** Web page address. */
  url?: string;
  /** A recording being turned into text (Recordings.kt job id). */
  recordingId?: string;
  /** Recording progress, 0–1, while it is read. */
  progress?: number;
  /** Selected text: the app that sent it can take new text back. */
  replaceable?: boolean;
  /** Something went wrong reading it (shown instead of the chips). */
  error?: string;
  /** What kind of file it is in words ("Word document", "Spreadsheet"). */
  typeLabel?: string;
  /** A spreadsheet's file type (xlsx, ods, csv…): a changed sheet is saved in kind. */
  fileType?: FileType;
  /** A spreadsheet's sheets (questions are worked out on them) and its summary. */
  sheets?: Sheet[];
  summary?: string;
  /** A column was added: the sheet can be saved. */
  changed?: boolean;
  /** The last question about this sheet and its answer, for a follow-up ("and the least?"). */
  lastAsk?: { q: string; a: string };
  /**
   * A picture to ask about (the Ask screen shows it as a shared picture); a PDF opened with
   * its first pages only: the copy the rest is read from when it is first asked about.
   */
  path?: string;
  /**
   * The file itself while it stays attached (a PDF, text or sheet), so "send this to Sam" has
   * the exact file to send (share.ts); deleted when the attachment is closed.
   */
  keptPath?: string;
  /**
   * Several things sent with one request (many-inputs.ts): each one's text under its name.
   * [text] is then all of them joined.
   */
  sections?: { label: string; text: string }[];
  /** Of a set: the ones that could not be read (said under each answer). */
  skipped?: string[];
  /** Of a set: its photos' files, in the order sent (a PDF of them is made from these). */
  photos?: string[];
  /** A video's still pictures, and what is in them once looked at. */
  frames?: { path: string; atMs: number }[];
  frameNotes?: string;
  /** Pictures through the whole video, read once for the text on screen (src/video/timeline.ts). */
  screenFrames?: { path: string; atMs: number }[];
  /** Small pictures through the whole video (one every 2 s), for the picture search. */
  pictureFrames?: { path: string; atMs: number }[];
  /** Their fast vectors, kept after the pictures are deleted: what a question looks like, where. */
  screenVectors?: { atMs: number; v: number[] }[];
  /** The text read from them, "[0:38] PERMIT HOLDERS ONLY" (empty: none found). */
  screenText?: string;
  /** A video link's own details (title, description), said before the rest. */
  about?: string;
  /** A video's speech can't be read on this phone (only its pictures are). */
  noSpeech?: boolean;
  /** A video's length, its file kept to play on tap, and a small still of it (the chat's chip). */
  durationMs?: number;
  playPath?: string;
  thumbPath?: string;
  /** A video too long to look at in full: said under its first answer. */
  longVideo?: boolean;
  /** The long-video note was said once already. */
  noteSaid?: boolean;
};

/**
 * The name to show for a picked or shared file. Android's file picker can give the document's
 * id ("msf:1000101511", "document:42") where the file name should be, which lost the extension,
 * so the kind was guessed wrong: the name the phone has for it ([displayName], read natively)
 * wins, and an id gets a plain name with the extension of its type.
 */
export function attachedName(raw: string | undefined, mime?: string, displayName?: string | null) {
  const shown = displayName?.trim();
  if (shown) return shown;
  const name = (raw ?? '').trim();
  const ext = extForMime(mime);
  const isId = !name || /^[a-z_-]*:?\d+$/i.test(name) || /^[a-z]+:[^.]*$/i.test(name);
  if (!isId) return extOf(name) || !ext ? name : `${name}.${ext}`;
  return ext ? `Attached file.${ext}` : 'Attached file';
}

/** A file that couldn't be read at all, named. */
export const unreadableText = (name: string) =>
  `I couldn't read "${name}": it may be damaged, empty or a kind of file I can't open. Try saving it again, or as a CSV.`;

/** The limits of one reading (long-read-logic.ts), under the name the callers know. */
export const DOC_LIMITS = READ_LIMITS;

const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/i;

/** The first web address in [text], without trailing punctuation. */
export function firstUrl(text: string): string | null {
  const m = URL_RE.exec(text);
  if (!m) return null;
  return m[0].replace(/[).,;:!?\]]+$/, '');
}

/** Shared text that is only a link (and maybe its page title): read the page, not the text. */
export function isJustLink(text: string, subject = ''): boolean {
  const url = firstUrl(text);
  if (!url) return false;
  const rest = text.replace(url, '').replace(subject, '').trim();
  return rest.length <= 120 && rest.split(/\s+/).filter(Boolean).length <= 16;
}

/** Suggested first questions, by kind (buttons above the composer; typing anything works too). */
export function suggestions(a: Attachment): { label: string; question: string }[] {
  switch (a.kind) {
    case 'selection':
      return [
        { label: 'Proofread', question: 'Proofread this and fix any mistakes.' },
        { label: 'Friendlier', question: 'Rewrite this to sound friendlier.' },
        { label: 'More professional', question: 'Rewrite this to sound more professional.' },
        { label: 'Shorter', question: 'Make this shorter.' },
        { label: 'Summarise', question: 'Summarise this.' },
        { label: 'Draft a reply', question: 'Draft a short reply to this.' },
      ];
    case 'sheet':
      return [
        { label: "What's in it", question: SHEET_SUMMARY_QUESTION },
        { label: 'Totals', question: 'What are the totals of the number columns?' },
        { label: 'Summarise', question: 'Summarise this spreadsheet.' },
      ];
    case 'video':
      return [
        { label: 'Summarise', question: 'Summarise this video.' },
        ...(a.text ? [{ label: 'Transcript', question: TRANSCRIPT_QUESTION }] : []),
      ];
    case 'audio':
      return [
        { label: 'Summarise', question: 'Summarise this recording.' },
        { label: 'Action points', question: 'List the action points, with who does what.' },
        { label: 'Transcript', question: TRANSCRIPT_QUESTION },
      ];
    case 'page':
      return [
        { label: 'Summarise', question: 'Summarise this page.' },
        { label: 'Key points', question: 'What are the key points?' },
      ];
    default:
      return [
        { label: 'Summarise', question: 'Summarise this.' },
        { label: 'Action points', question: 'List the action points.' },
      ];
  }
}

/** The Transcript button shows the transcript itself (no model needed). */
export const TRANSCRIPT_QUESTION = 'Show the transcript.';

/** A spreadsheet's "What's in it" button: its sheets and columns, worked out in code. */
export const SHEET_SUMMARY_QUESTION = 'What is in this spreadsheet?';

/** How a share is named in prompts. */
export function docLabel(a: Attachment): string {
  switch (a.kind) {
    case 'audio':
      return `the transcript of the recording "${a.name}"`;
    case 'video':
      return `the video "${a.name}" (what is seen and said in it)`;
    case 'sheet':
      return `the spreadsheet "${a.name}"`;
    case 'page':
      return `the web page "${a.name}"`;
    case 'selection':
      return 'text from another app';
    case 'pdf':
      return `the PDF "${a.name}"${pdfPagesNote(a)}`;
    case 'set':
      return `the ${a.name} sent with the request`;
    default:
      return `the document "${a.name}"`;
  }
}

/**
 * An attached PDF is read up to this many characters, its first pages: one reading of the
 * model. Read whole (30 pages, in parts), a 60-page report took 157 s to answer (phone, vc17).
 */
export const ATTACHED_PDF_CHARS = DOC_LIMITS.singleChars;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * A PDF's page count from the PDF reader, with the pages read when not all were: " (60 pages;
 * only pages 1–6 were read)". The model was guessing the count from the text ("4 pages", vc17).
 */
export function pdfPagesNote(a: Pick<Attachment, 'pages' | 'pagesRead'>): string {
  if (!a.pages) return '';
  const read = a.pagesRead ?? a.pages;
  if (read >= a.pages) return ` (${plural(a.pages, 'page')})`;
  const which = read === 1 ? 'page 1 was' : `pages 1–${read} were`;
  return ` (${plural(a.pages, 'page')}; only ${which} read)`;
}

/**
 * Under an answer from something not read whole: a PDF's pages read, or a file over the limit
 * of what can be read here. Null when all of it was read.
 */
export function unreadLine(
  a: Pick<Attachment, 'kind' | 'name' | 'pages' | 'pagesRead' | 'partial' | 'skipped'>,
): string | null {
  if (a.kind === 'pdf') {
    const pages = pdfPartLine(a);
    if (pages) return pages;
    return a.partial ? '(Some pages are scans I could not read: this is from the others.)' : null;
  }
  if (a.kind === 'set') {
    const lines = [
      a.skipped?.length
        ? `(I could not read ${a.skipped.map((s) => `“${s}”`).join(', ')}: ${a.skipped.length === 1 ? 'it is' : 'they are'} left out.)`
        : '',
      a.partial
        ? '(One of them is too long to read whole here: only its first part was read.)'
        : '',
    ].filter(Boolean);
    return lines.length ? lines.join(' ') : null;
  }
  return a.partial
    ? `(“${a.name}” is too long to read whole here: this is from the first part of it.)`
    : null;
}

/** Under an answer from a PDF read in part: which pages it is from. */
export function pdfPartLine(a: Pick<Attachment, 'pages' | 'pagesRead'>): string | null {
  if (!a.pages || a.pagesRead == null || a.pagesRead >= a.pages) return null;
  return `(From the first ${plural(a.pagesRead, 'page')} of ${a.pages}.)`;
}

/** The text cut into parts that each fit one model pass (long-read-logic.ts readParts). */
export function docParts(text: string): { parts: string[]; partial: boolean } {
  const r = readParts([{ label: '', text }]);
  return { parts: r.parts.map((p) => p.text), partial: r.partial };
}

/** One pass: the whole text and the question. */
export const docPrompt = (question: string, label: string, text: string) =>
  wholePrompt(question, label, text);

export { combinePrompt, usefulNotes };
/** One part of a long text: short notes for the question. */
export const partPrompt = notesPrompt;
export const DOC_NOTHING_FOUND = NOTHING_FOUND;

export const DOC_SYSTEM =
  "You are Sidekick, the user's assistant on their phone. Answer plainly and briefly, from the given text only. Use the same language as the text.";

// --- Recordings: who said what ---

export type RecordingLine = {
  at: number;
  durationMs: number;
  text: string;
  voice?: number[] | null;
};
export type TranscriptLine = { at: number; speaker: string; text: string };

/** Parses the native job's lines (one JSON object per line); bad lines are skipped. */
export function parseRecordingLines(raw: string): RecordingLine[] {
  const out: RecordingLine[] = [];
  for (const l of raw.split('\n')) {
    if (!l.trim()) continue;
    try {
      const o = JSON.parse(l) as RecordingLine;
      if (typeof o.at === 'number' && typeof o.text === 'string' && o.text.trim()) out.push(o);
    } catch {}
  }
  return out.sort((a, b) => a.at - b.at);
}

type Voice = { label: string; centroid: number[]; n: number };

/**
 * Speakers within one recording, with no enrolment: the same voice rules as Listen
 * (src/memory/voices.ts). Lines in the owner's voice are "You"; other voices are "Speaker 1, 2…"
 * in the order they first speak. A line too short to judge goes to a voice only when it clearly
 * sounds like one (else "Someone"); a line with no voiceprint at all (under 1.5 s) joins the line
 * before it when that was under 2 s ago (a quick "yes"), else "Someone". Nothing is saved as a
 * person: the labels exist only in this transcript.
 */
export function labelSpeakers(lines: RecordingLine[], owner: number[] | null): TranscriptLine[] {
  const voices: Voice[] = [];
  const out: TranscriptLine[] = [];
  let prev: { label: string; end: number } | null = null;
  for (const l of lines) {
    let label = 'Someone';
    const v = l.voice && l.voice.length ? l.voice : null;
    if (v) {
      const ownerSim = owner ? cosine(v, owner) : -1;
      const sims = voices.map((x) => cosine(v, x.centroid));
      const bestI = sims.reduce((b, s, i) => (s > (sims[b] ?? -1) ? i : b), 0);
      const best = voices.length ? sims[bestI] : -1;
      if (owner && ownerSim >= SAME_VOICE && ownerSim >= best) label = 'You';
      else if (best >= SAME_VOICE) {
        const x = voices[bestI];
        x.centroid = x.centroid.map((c, k) => (c * x.n + v[k]) / (x.n + 1));
        x.n++;
        label = x.label;
      } else if (l.durationMs >= NEW_VOICE_MIN_MS) {
        const x = { label: `Speaker ${voices.length + 1}`, centroid: [...v], n: 1 };
        voices.push(x);
        label = x.label;
      } else if (
        best >= SHORT_CLIP_SIM &&
        best - Math.max(ownerSim, ...sims.filter((_, i) => i !== bestI), -1) >= SHORT_CLIP_MARGIN
      ) {
        label = voices[bestI].label;
      }
    } else if (prev && l.at - prev.end < 2000) {
      label = prev.label;
    }
    out.push({ at: l.at, speaker: label, text: l.text.trim() });
    prev = { label, end: l.at + l.durationMs };
  }
  return out;
}

/** 75_000 → "1:15"; an hour or more → "1:02:03". */
export function clockOf(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Room for the attached file's matches beside the memory notes (characters). */
export const FILE_MATCH_CHARS = 1_500;

/**
 * A table has no passage that shares words with a question about it: "How many kilometres did I
 * run in total?" shares none with "Distance km | 5.2" (the question went to memory and the
 * attached runs.csv gave nothing, file_types, 8 Dec 2026). So the table goes with the notes as
 * its overview (each number column with its exact total) and, when they fit the same room, its
 * rows. Null when it is not a table or the overview does not fit.
 */
function tableOverview(
  a: Pick<Attachment, 'kind' | 'summary'>,
  rows: string,
): { text: string; used: number; of: number } | null {
  const summary = a.kind === 'sheet' ? (a.summary ?? '').trim() : '';
  if (!summary || summary.length > FILE_MATCH_CHARS) return null;
  const both = `${summary}\n\n${rows}`;
  return { text: both.length <= FILE_MATCH_CHARS ? both : summary, used: 1, of: 1 };
}

/**
 * The attached file's passages that best match a question answered from memory, labelled with the
 * file and what its times are: a question about my own life still has the file in front of it
 * ("When is Priya mentioned?" about a shared video went to memory and was answered "at 5
 * o'clock" from a note, video_files W2, 8 Dec 2026). '' when nothing in it matches.
 */
export function fileMatchesPart(a: Attachment, question: string): string {
  const text = a.kind === 'video' ? videoText(a) : (a.text ?? '');
  if (!text.trim()) return '';
  const found =
    lookupPassages([{ label: a.name, text }], question, FILE_MATCH_CHARS) ?? tableOverview(a, text);
  if (!found) return '';
  const times =
    a.kind === 'video' || a.kind === 'audio'
      ? ' A time in [m:ss] is how far into the file it is said or seen, not a time of day; say it as "at 0:51", without brackets.'
      : '';
  return `From the attached file "${a.name}" (the parts that best match the question).${times}
${found.text}

`;
}

/** A video as text: what its still pictures show, then what is said. */
export function videoText(
  a: Pick<Attachment, 'frameNotes' | 'text' | 'noSpeech' | 'screenText' | 'about'>,
): string {
  const parts: string[] = [];
  if (a.about) parts.push(a.about);
  if (a.frameNotes) parts.push(`What is seen (still pictures through the video):\n${a.frameNotes}`);
  if (a.screenText) parts.push(`Text on screen, with the time it is seen:\n${a.screenText}`);
  if (a.text) parts.push(`What is said:\n${a.text}`);
  else if (a.noSpeech) parts.push("(The speech in it can't be read on this phone.)");
  return parts.join('\n\n');
}

/** One speaker's lines are joined into one stamped line while they start within this (ms). */
export const TRANSCRIPT_JOIN_MS = 10_000;

/**
 * "[0:12] Speaker 1: …" with one speaker's lines in a row joined, but never over more than
 * TRANSCRIPT_JOIN_MS: joined without limit, a video with one voice became one line stamped [0:02],
 * and "When is Priya mentioned?" (said at 0:52) was answered "at [0:02]" (video_files W2, 8 Dec
 * 2026).
 */
export function transcriptText(lines: TranscriptLine[]): string {
  const merged: TranscriptLine[] = [];
  for (const l of lines) {
    const last = merged[merged.length - 1];
    if (last && last.speaker === l.speaker && l.at - last.at < TRANSCRIPT_JOIN_MS)
      last.text = `${last.text} ${l.text}`;
    else merged.push({ ...l });
  }
  return merged.map((l) => `[${clockOf(l.at)}] ${l.speaker}: ${l.text}`).join('\n');
}

/** How many different people a transcript has (for "3 voices"). */
export function voiceCount(lines: TranscriptLine[]): number {
  return new Set(lines.map((l) => l.speaker).filter((s) => s !== 'Someone')).size;
}

/** The chat line when a recording has been read. */
export function recordingReadyLine(name: string, lines: TranscriptLine[], totalMs: number): string {
  if (!lines.length) return `I couldn't hear any speech in "${name}".`;
  const n = voiceCount(lines);
  const voices = n > 1 ? `, ${n} voices` : '';
  return `"${name}" is read (${clockOf(totalMs)}${voices}) and saved to your memory. Ask me about it.`;
}

/** Tab-separated lines a pasted block needs to be read as a table (header plus two rows). */
const PASTED_TABLE_ROWS = 3;

/**
 * A table pasted into the question (cells copied from a spreadsheet or a web page arrive as
 * tab-separated lines) and the question around it, so it is worked out on the cells like an
 * attached spreadsheet: sums are exact, not added up by the model. Null without such a block.
 */
export function pastedTable(text: string): { table: string; question: string } | null {
  const lines = text.split(/\r?\n/);
  const isRow = (l: string) => l.includes('\t') && l.trim().length > 0;
  let best: [number, number] | null = null;
  for (let i = 0; i < lines.length;) {
    let j = i;
    while (j < lines.length && isRow(lines[j])) j++;
    if (j - i >= PASTED_TABLE_ROWS && (!best || j - i > best[1] - best[0])) best = [i, j];
    i = Math.max(j, i + 1);
  }
  if (!best) return null;
  const [from, to] = best;
  // Words typed before the paste on the same line ("Total per project: <cells>") are the
  // question, not the first header: they end at the last ": ", "? " or ". " in the first cell.
  const first = lines[from];
  const cell = first.slice(0, first.indexOf('\t'));
  const m = /^(.*[:?.])\s+(\S[^:?.]*)$/.exec(cell);
  const header = m ? first.slice(m[1].length).trimStart() : first;
  const question = [...lines.slice(0, from), m ? m[1] : '', ...lines.slice(to)]
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n');
  return { table: [header, ...lines.slice(from + 1, to)].join('\n'), question };
}

/**
 * How a changed spreadsheet is saved: a workbook (Excel, OpenDocument, old Excel) as an Excel
 * workbook with all its sheets, a CSV / pasted table as CSV. An .xlsx was saved as CSV before.
 */
export function sheetSaveAs(type: FileType | undefined): {
  ext: 'xlsx' | 'csv';
  mime: string;
} {
  return type === 'xlsx' || type === 'xls' || type === 'ods'
    ? { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
    : { ext: 'csv', mime: 'text/csv' };
}
