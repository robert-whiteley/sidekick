/**
 * Asking about something shared into Sidekick (share-in.ts): a PDF (the folder-source PDF
 * reader), a text document, a recording (transcribed natively in the background with who said
 * what, then saved to memory), a web page (Online on only: that one page is fetched) and text
 * selected in another app (proofread, rewrite… and the new text handed back). Long texts are read
 * in parts that fit the model. Logic: shared-doc-logic.ts.
 */
import { record } from './activity';
import SidekickNative from '../../modules/sidekick-native';
import { integrationsNative, type RecordingStatus } from '@/integrations/native';
import { rememberExchange, ownerVoice } from '@/memory/store';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { readDeviceFile } from '@/files/device';
import { extOf, fileType, TYPE_LABEL } from '@/files/kinds';
import { chartFromRows, drawable } from '@/files/chart';
import { csvSheet, type Scalar, type Sheet, sheetSummary, sheetText, toCsv } from '@/files/sheet';
import { sheetsMarkdown } from '@/files/tables';
import type { ItemLink } from '@/integrations/types';
import { toXlsx } from '@/files/xlsx-write';
import { DESCRIBE_PROMPT, parseDescription } from '@/memory/photo-text';
import {
  NEUTRAL_QUESTION,
  pictureMatches,
  countPictures,
  countAcrossMoments,
  evenMoments,
  parseThing,
  pictureMatchLine,
  type PictureVector,
  sampleTimes,
  screenTextLines,
  TIMELINE,
} from '@/video/timeline';
import { addSharedFile, readPdf } from '@/memory/sources';
import { clipText, type WebSource } from '@/web/lookup-logic';
import { isOnline } from '@/web/lookup';
import { joinLinks, linkProblem, NO_CAPTIONS_NOTE, urlCount, urlsIn } from '@/web/link-logic';
import { fetchLink } from '@/web/page';
import { siteOf } from '@/web/page-logic';
import { renderInBrowser } from '@/web/render';
import { openAtLink, youtubeId } from '@/video/links';
import { countReply } from '@/memory/recall-logic';
import { canReadVideo, readVideoLink, rememberVideo } from './video-link';
import { LONG_VIDEO_NOTE, thumbnailAt, videoPlan, videoSummary } from './video-attach-logic';
import { videoReading } from './video-reading';
import { labelCheck, labelReply, replyLang, SAFE_HINT } from './label-guard';
import { currentRegion } from './region';
import { supportReply } from './support-reply';
import { answerStopped, askLlm } from './llm';
import { queueOnline } from './online-queue';
import { onlineAllowed } from './online-access';
import type { SharedItem } from './share-in';
import {
  ATTACHED_PDF_CHARS,
  type Attachment,
  attachedName,
  clockOf,
  DOC_LIMITS,
  docLabel,
  firstUrl,
  labelSpeakers,
  parseRecordingLines,
  unreadLine,
  recordingReadyLine,
  SHEET_SUMMARY_QUESTION,
  sheetSaveAs,
  TRANSCRIPT_QUESTION,
  transcriptText,
  unreadableText,
  videoText,
} from './shared-doc-logic';
import { answerSheetQuestion, SHEET_SYSTEM } from './sheet-query';
import { type ReadAsk, readAndAnswer } from './long-read';
import { pixelPhotos, SET_PHOTOS_SYSTEM, setPhotosPrompt } from './many-inputs-logic';
import { errorLabel, logLabel } from './log';
import { safeFileName } from './device-tools-logic';
import { drawChart } from './save-as';

export type SharedAnswer = {
  text: string;
  ms: number;
  web?: WebSource[];
  waitingOnline?: boolean;
  /** Changes to keep on the attachment (a page read, a video looked at, a column added). */
  update?: Partial<Attachment>;
  /** A chart drawn for the answer (a sheet's numbers): its file, shown in the chat, and Save. */
  chart?: string;
  links?: ItemLink[];
};

/** What the chat attaches for a share (a picture or plain text are handled by the Ask screen). */
export async function attachmentFor(item: SharedItem): Promise<Attachment | null> {
  const at = item.at || Date.now();
  if (typeof item.selection === 'string' && item.selection.trim()) {
    return {
      kind: 'selection',
      name: 'Selected text',
      at,
      text: item.selection,
      replaceable: !item.readonly && !!integrationsNative()?.processTextWaiting?.(),
    };
  }
  if (item.fileError)
    return {
      kind: 'file',
      name: item.fileError,
      at,
      error: "I couldn't open that file (it may be too big: up to 400 MB works).",
    };
  if (item.filePath)
    return fileAttachment(item.filePath, item.fileName || 'Shared file', item.mime, at);
  // A page read in the in-app browser: its text is already here, so nothing is requested again.
  if (item.page)
    return { kind: 'page', name: item.page.title, at, url: item.page.url, text: item.page.text };
  const url = firstUrl(item.text ?? '');
  if (url) return { kind: 'page', name: item.subject?.trim() || siteOf(url), at, url };
  return null;
}

/**
 * A file shared in or attached: read with the file readers (src/files), a PDF with the PDF
 * reader, a recording or video's speech in the background. The copy in the cache is removed once
 * read (a recording's or video's when its speech is read).
 */
export async function fileAttachment(
  path: string,
  name: string,
  mime: string | undefined,
  at: number,
  /** Keep the file while the attachment is open, so "send this" has it (share.ts). A file behind
   * a link is read once and removed, as before. */
  keep = true,
): Promise<Attachment> {
  const guess = fileType(name, mime);
  if (guess === 'audio') return startRecording(path, name, at);
  if (guess === 'video') return startVideo(path, name, at);
  let keepFile = false;
  try {
    const r = await readDeviceFile(path, name, mime);
    const typeLabel = r.label;
    switch (r.kind) {
      case 'media':
        if (r.type === 'audio') {
          keepFile = true;
          return startRecording(path, name, at);
        }
        if (r.type === 'video') {
          keepFile = true;
          return await startVideo(path, name, at);
        }
        if (r.type === 'image') {
          keepFile = true;
          return { kind: 'image', name, at, path, typeLabel };
        }
        {
          // Opened with the first pages that fit one reading (the page count is the PDF
          // reader's); the rest is read when it is first asked about (wholePdf), so the copy
          // stays until then.
          const pdf = await readPdf(path, { maxChars: ATTACHED_PDF_CHARS });
          if (!pdf.text.trim() && pdf.pagesRead >= pdf.pages)
            return { kind: 'pdf', name, at, error: "I couldn't find any text in this PDF." };
          const more = pdf.pagesRead < pdf.pages;
          keepFile = keep || more;
          return {
            kind: 'pdf',
            name,
            at,
            ...(keep ? { keptPath: path } : {}),
            text: pdf.text,
            partial: !pdf.complete || more,
            pages: pdf.pages,
            pagesRead: pdf.pagesRead,
            ...(more ? { path } : {}),
          };
        }
      case 'text':
        keepFile = keep;
        return {
          kind: 'text',
          name: r.title || name,
          at,
          ...(keep ? { keptPath: path } : {}),
          text: r.text,
          partial: r.truncated,
          typeLabel,
        };
      case 'sheet':
        keepFile = keep;
        return {
          kind: 'sheet',
          name,
          at,
          ...(keep ? { keptPath: path } : {}),
          text: r.text,
          partial: r.truncated,
          typeLabel,
          fileType: r.type,
          sheets: r.sheets,
          summary: r.summary,
        };
      default:
        return { kind: 'file', name, at, typeLabel, error: r.text };
    }
  } catch (e) {
    console.log(`[share] read failed (${logLabel(guess)}): ${errorLabel(e)}`);
    return { kind: 'file', name, at, typeLabel: TYPE_LABEL[guess], error: unreadableText(name) };
  } finally {
    // The text is in the chat now; the copy in the cache isn't needed.
    if (!keepFile) SidekickNative.deleteFile(path);
  }
}

/** Files bigger than this aren't copied in (as for shares, PhoneExtras.kt). */
const ATTACH_MAX_BYTES = 400_000_000;

/**
 * The paperclip: the system file picker (any kind of file, on both phones), the file copied into
 * the cache like a share. Null if nothing was picked.
 */
export async function pickAttachment(): Promise<SharedItem | null> {
  const r = await File.pickFileAsync({ mimeTypes: ['*/*'] });
  if (r.canceled || !r.result) return null;
  const picked = r.result;
  const at = Date.now();
  const mime = picked.type || undefined;
  let shown: string | null = null;
  try {
    shown = SidekickNative.displayName?.(picked.uri) ?? null;
  } catch (e) {
    console.log(`[attach] name: ${errorLabel(e)}`);
  }
  const name = attachedName(picked.name, mime, shown);
  if ((picked.size ?? 0) > ATTACH_MAX_BYTES) return { fileError: name, at };
  try {
    const dir = new Directory(Paths.cache, 'attached');
    if (!dir.exists) dir.create({ intermediates: true });
    // Pictures stay for the questions after; anything left from earlier days goes.
    for (const old of dir.list())
      if (old instanceof File && at - (old.modificationTime ?? at) > 2 * 86_400_000) old.delete();
    // A plain name for the copy (the real name travels with it), so its path needs no escaping.
    const ext = extOf(name)
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 8);
    const copy = new File(dir, ext ? `${at}.${ext}` : String(at));
    // copy() returns a promise (expo-file-system 58): the copy is only there once it settles.
    await picked.copy(copy);
    return {
      filePath: copy.uri.replace(/^file:\/\//, ''),
      fileName: name,
      mime,
      at,
    };
  } catch (e) {
    console.log(`[attach] copy failed: ${errorLabel(e)}`);
    return { fileError: name, at };
  }
}

// --- Videos: a few still pictures, and the speech like a recording ---

/** Still pictures taken from a video (looked at when it is first asked about). */
const VIDEO_FRAMES = 4;
const FRAME_EDGE = 768;

const frameDir = (at: number, kind: string) =>
  new Directory(Paths.cache, 'video-frames', `v${at}${kind}`).uri.replace(/^file:\/\//, '');

async function startVideo(path: string, name: string, at: number): Promise<Attachment> {
  let frames: { path: string; atMs: number }[] = [];
  let durationMs = 0;
  try {
    const got = await SidekickNative.videoFrames?.(
      path,
      VIDEO_FRAMES,
      frameDir(at, ''),
      FRAME_EDGE,
    );
    frames = got?.frames ?? [];
    durationMs = got?.durationMs ?? 0;
  } catch (e) {
    console.log(`[share] video frames failed: ${errorLabel(e)}`);
  }
  // A long video gets fewer pictures (video-attach-logic.ts): its speech is read in the
  // background however long it is, and the chat says what was and wasn't looked at.
  const plan = videoPlan(durationMs);
  // The chip's still: kept with the video while it is attached (a small file, cleaned with it).
  let thumbPath: string | undefined;
  try {
    const t = thumbnailAt(durationMs);
    thumbPath = (await SidekickNative.videoFramesAt?.(path, [t], frameDir(at, 'thumb'), 360))
      ?.frames[0]?.path;
  } catch (e) {
    console.log(`[video] thumbnail failed: ${errorLabel(e)}`);
  }
  // Pictures through the whole video, read for their text at the first question (each takes a
  // second): cut now, while the file is still here.
  let screenFrames: { path: string; atMs: number }[] = [];
  try {
    const times = sampleTimes(durationMs, TIMELINE.everyMs, plan.screenMax);
    if (times.length)
      screenFrames =
        (await SidekickNative.videoFramesAt?.(path, times, frameDir(at, 'screen'), TIMELINE.edge))
          ?.frames ?? [];
  } catch (e) {
    console.log(`[video] pictures failed: ${errorLabel(e)}`);
  }
  // The fast picture model, fetched now if this phone has not got it yet (the live camera fetches
  // it too): without it the small pictures wait (video_files W4 had none, 8 Dec 2026).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('./fast-embed') as typeof import('./fast-embed')).fetchFastEmbedderInBackground();
  // Small pictures closer together for the picture search: a thing in view for a few seconds
  // falls between pictures 5 s apart (two of five gates did, video_files W4, 8 Dec 2026).
  let pictureFrames: { path: string; atMs: number }[] = [];
  try {
    const times = sampleTimes(durationMs, TIMELINE.pictureEveryMs, plan.pictureMax);
    if (times.length && plan.pictureMax > 0)
      pictureFrames =
        (
          await SidekickNative.videoFramesAt?.(
            path,
            times,
            frameDir(at, 'pictures'),
            TIMELINE.pictureEdge,
          )
        )?.frames ?? [];
  } catch (e) {
    console.log(`[video] small pictures failed: ${errorLabel(e)}`);
  }
  // The file stays (not deleted when its speech is read) so a tap on the chip plays it.
  const speech = startRecording(path, name, at, true);
  // Another recording still being read: try again after it.
  if (speech.error && integrationsNative()?.recordingStart) {
    SidekickNative.deleteFile(path);
    if (thumbPath) SidekickNative.deleteFile(thumbPath);
    frames.forEach((f) => SidekickNative.deleteFile(f.path));
    screenFrames.forEach((f) => SidekickNative.deleteFile(f.path));
    pictureFrames.forEach((f) => SidekickNative.deleteFile(f.path));
    return { ...speech, kind: 'video' };
  }
  const noSpeech = !speech.recordingId;
  if (!frames.length && noSpeech) {
    SidekickNative.deleteFile(path);
    return { kind: 'video', name, at, error: "I couldn't read this video on this phone." };
  }
  return {
    kind: 'video',
    name,
    at,
    typeLabel: 'Video',
    frames,
    screenFrames: screenFrames.length ? screenFrames : undefined,
    pictureFrames: pictureFrames.length ? pictureFrames : undefined,
    recordingId: speech.recordingId,
    progress: noSpeech ? 1 : 0,
    noSpeech: noSpeech || undefined,
    durationMs: durationMs || undefined,
    playPath: path,
    thumbPath,
    longVideo: plan.long || undefined,
  };
}

/**
 * The text on screen through a video: each picture read once (and given its fast vector, for
 * questions about what is seen, when there are no small pictures for that), then deleted.
 */
async function readScreenText(
  frames: { path: string; atMs: number }[],
  onStatus: (line: string) => void,
  embed = true,
): Promise<{ text: string; vectors: PictureVector[] }> {
  // Loaded when a video is asked about (it brings the model files' paths with it).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { photoTextOrNull } = require('./photo-ocr') as typeof import('./photo-ocr');
  const t0 = Date.now();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { embedImageFast } = require('./fast-embed') as typeof import('./fast-embed');
  const reads: { atMs: number; text: string | null }[] = [];
  const vectors: PictureVector[] = [];
  for (let i = 0; i < frames.length; i++) {
    onStatus(`Reading the text on screen (${i + 1} of ${frames.length})…`);
    try {
      if (!answerStopped())
        reads.push({ atMs: frames[i].atMs, text: await photoTextOrNull(frames[i].path) });
    } catch (e) {
      console.log(`[video] ocr failed: ${errorLabel(e)}`);
    }
    const v = !embed || answerStopped() ? null : await embedImageFast(frames[i].path);
    if (v) vectors.push({ atMs: frames[i].atMs, v });
    SidekickNative.deleteFile(frames[i].path);
  }
  const text = screenTextLines(reads);
  const lines = text ? text.split('\n') : [];
  console.log(
    `[video] screen text pictures=${frames.length} lines=${lines.length} vectors=${vectors.length} in ${Date.now() - t0} ms`,
  );
  return { text, vectors };
}

/** The small pictures' fast vectors (each a fraction of a second), then the pictures deleted. */
async function pictureVectors(
  frames: { path: string; atMs: number }[],
  onStatus: (line: string) => void,
): Promise<PictureVector[]> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { embedImageFast } = require('./fast-embed') as typeof import('./fast-embed');
  const t0 = Date.now();
  onStatus('Looking through the video…');
  const vectors: PictureVector[] = [];
  for (const f of frames) {
    const v = answerStopped() ? null : await embedImageFast(f.path).catch(() => null);
    if (v) vectors.push({ atMs: f.atMs, v });
  }
  console.log(
    `[video] small pictures=${frames.length} vectors=${vectors.length} in ${Date.now() - t0} ms`,
  );
  return vectors;
}

/** What the question looks for in the video's pictures, in a few words (null: nothing to find). */
async function pictureThing(q: string): Promise<string | null> {
  const r = await askLlm(
    `A question about a video: "${q}"\nWhat thing does it ask to find or count in the pictures? Reply with the thing in one to three words, or none.`,
    null,
    () => {},
    { maxTokens: 8, scratch: true },
  ).catch(() => null);
  return r ? parseThing(r.text) : null;
}

/**
 * "How many gates are in this video?": Gemma counts in the pictures at the moments the search
 * found, and the numbers add across moments (video_files W4 answered from the speech and four
 * stills; with the picture search alone it found where, not how many). A reply that is no number
 * (the question was not a count) adds nothing, so the model decides, not a word list.
 */
async function countInVideo(
  pictures: { path: string; atMs: number }[],
  vectors: PictureVector[],
  asked: number[],
  neutral: number[] | null,
  q: string,
  onStatus: (line: string) => void,
  spread = false,
): Promise<string> {
  const found = pictureMatches(vectors, asked, neutral).moments;
  const moments = found.length || !spread ? found : evenMoments(pictures);
  const picks = countPictures(pictures, moments);
  if (!picks.length) return '';
  const t0 = Date.now();
  const counts: (number | null)[] = [];
  for (const [i, p] of picks.entries()) {
    if (answerStopped()) break;
    onStatus(`Counting in picture ${i + 1} of ${picks.length}…`);
    const r = await askLlm(
      `This is one picture from a video. The question about the video: "${q}" How many of the things the question asks about are in this picture? Count only those: things that merely look alike are not counted, and none is 0. Answer with one number only.`,
      p.path,
      () => {},
      { maxTokens: 4, scratch: true },
    ).catch(() => null);
    counts.push(r ? countReply(r.text) : null);
  }
  const total = countAcrossMoments(counts);
  console.log(
    `[video] counted in ${picks.length} pictures in ${Date.now() - t0} ms: ${total ?? 'no number'}`,
  );
  return total != null && total > 0
    ? `\n\nCounted by looking at ${picks.length} pictures, one at each moment: ${total} in all (add up the moments; say "about" if unsure).`
    : '';
}

/** What a video's still pictures show (the chat model looks at each; once per video). */
export async function describeFrames(
  frames: { path: string; atMs: number }[],
  onStatus: (line: string) => void,
): Promise<string> {
  const lines: string[] = [];
  for (let i = 0; i < frames.length; i++) {
    onStatus(`Looking at the video (${i + 1} of ${frames.length})…`);
    const f = frames[i];
    const r = await askLlm(DESCRIBE_PROMPT, f.path, () => {}, { maxTokens: 120, scratch: true });
    const d = parseDescription(r.text);
    if (d) lines.push(`[${clockOf(f.atMs)}] ${d}`);
    SidekickNative.deleteFile(f.path);
  }
  return lines.join('\n');
}

// --- Recordings ---

/** [keepFile]: the file stays after reading (a video the chat plays on tap). */
type KeptRecording = { id: string; path: string; name: string; at: number; keepFile?: boolean };
const KV_RECORDINGS = 'shared-recordings.v1';

function kept(): KeptRecording[] {
  try {
    const v = SidekickNative.kvGet(KV_RECORDINGS);
    return v ? (JSON.parse(v) as KeptRecording[]) : [];
  } catch {
    return [];
  }
}
const keep = (list: KeptRecording[]) => SidekickNative.kvSet(KV_RECORDINGS, JSON.stringify(list));

function startRecording(path: string, name: string, at: number, keepFile = false): Attachment {
  const n = integrationsNative();
  const id = `rec${at}`;
  if (!n?.recordingStart)
    return { kind: 'audio', name, at, error: "Recordings can't be read on this phone yet." };
  keep([
    ...kept().filter((r) => r.id !== id),
    { id, path, name, at, ...(keepFile ? { keepFile } : {}) },
  ]);
  if (!n.recordingStart(id, path))
    return {
      kind: 'audio',
      name,
      at,
      error: 'Another recording is still being read. Try again after it.',
    };
  return { kind: 'audio', name, at, recordingId: id, progress: 0 };
}

export function recordingStatus(id: string): RecordingStatus | null {
  try {
    return integrationsNative()?.recordingStatus?.(id) ?? null;
  } catch {
    return null;
  }
}

/** Calls [onChange] while recordings are being read (native progress events). */
export function watchRecordings(onChange: () => void): () => void {
  const sub = integrationsNative()?.addListener?.('onRecording', onChange);
  return () => sub?.remove();
}

export type ReadRecording = { name: string; text: string; line: string };

/**
 * A recording that has been read: who said what, saved to memory as a file (not off the record),
 * the native copy and the audio file removed. Null if it isn't finished.
 */
export async function finishRecording(
  id: string,
  offRecord: boolean,
): Promise<ReadRecording | null> {
  const n = integrationsNative();
  const st = recordingStatus(id);
  if (!n || !st || (!st.finished && !st.error)) return null;
  const rec = kept().find((r) => r.id === id);
  const name = rec?.name ?? 'the recording';
  const done = () => {
    n.recordingForget?.(id);
    if (rec && !rec.keepFile) SidekickNative.deleteFile(rec.path);
    keep(kept().filter((r) => r.id !== id));
  };
  if (st.error) {
    done();
    return { name, text: '', line: `I couldn't read "${name}": ${st.error}` };
  }
  const lines = labelSpeakers(
    parseRecordingLines(n.recordingLines?.(id) ?? ''),
    await ownerVoice().catch(() => null),
  );
  const text = transcriptText(lines);
  if (text && !offRecord) {
    const day = new Date(rec?.at ?? Date.now()).toDateString().slice(4, 10);
    await addSharedFile(id, `recording "${name}" (shared ${day}, who said what)`, text, rec?.at);
  }
  done();
  return { name, text, line: recordingReadyLine(name, lines, st.totalMs) };
}

/**
 * At start: recordings left unfinished when the app was closed carry on; finished ones not yet
 * saved are saved. Returns those finished now.
 */
export async function resumeRecordings(offRecord: boolean): Promise<ReadRecording[]> {
  const n = integrationsNative();
  if (!n?.recordingStart) return [];
  const out: ReadRecording[] = [];
  for (const r of kept()) {
    const st = recordingStatus(r.id);
    if (!st) {
      keep(kept().filter((x) => x.id !== r.id));
      continue;
    }
    if (st.finished || st.error) {
      const done = await finishRecording(r.id, offRecord).catch(() => null);
      if (done) out.push(done);
    } else if (!st.running) n.recordingStart(r.id, r.path);
  }
  return out;
}

export function cancelRecording(id: string) {
  const n = integrationsNative();
  n?.recordingCancel?.(id);
  n?.recordingForget?.(id);
  const rec = kept().find((r) => r.id === id);
  if (rec) SidekickNative.deleteFile(rec.path);
  keep(kept().filter((r) => r.id !== id));
}

// --- Answers ---

/**
 * Reads [text] and answers: one pass, or part by part when it is long (long-read.ts: all of it
 * or a look-up, as the model says the request needs).
 */
export async function answerFromText(
  label: string,
  text: string,
  question: string,
  onText: (full: string) => void,
  onStatus: (line: string) => void = () => {},
  more: Partial<ReadAsk> = {},
): Promise<{ text: string; ms: number }> {
  const r = await readAndAnswer(
    { what: label, sections: [{ label, text }], question, ...more },
    onText,
    onStatus,
  );
  return { text: r.text, ms: r.ms };
}

/** Pages read of an attached PDF at most (a long book has a few hundred). */
const ATTACHED_PDF_PAGES = 3000;

/**
 * An attached PDF opened with only its first pages: the rest is read now, page by page (text in
 * the page, else OCR), with the page shown as progress; Stop ends it and what was read so far
 * is kept. Returns what changed on the attachment (nothing when it was whole already).
 */
export async function wholePdf(
  a: Attachment,
  onStatus: (line: string) => void,
): Promise<Partial<Attachment>> {
  if (a.kind !== 'pdf' || !a.path || !a.pages || (a.pagesRead ?? 0) >= a.pages) return {};
  try {
    const pdf = await readPdf(a.path, {
      maxPages: ATTACHED_PDF_PAGES,
      onPage: (i, of) => onStatus(`Reading page ${i + 1} of ${of}…`),
      stop: answerStopped,
    });
    const whole = pdf.pagesRead >= pdf.pages;
    // All of it is text in the chat now: the copy in the cache isn't needed.
    if (whole) SidekickNative.deleteFile(a.path);
    return {
      text: pdf.text,
      pages: pdf.pages,
      pagesRead: pdf.pagesRead,
      partial: !pdf.complete || !whole,
      ...(whole ? { path: undefined } : {}),
    };
  } catch (e) {
    console.log(`[share] pdf read failed: ${errorLabel(e)}`);
    return {};
  }
}

const pageSource = (url: string, title: string, text: string): WebSource => ({
  name: siteOf(url),
  title,
  url,
  text: clipText(text),
});

// --- Links: any kind of page or file behind a web address ---

/** What one link gave: text to answer from, or (a file) an attachment for the file readers. */
type LinkRead =
  | {
      ok: true;
      url: string;
      title: string;
      text: string;
      /** Said under the answer (a paywall, no captions, only the first pages). */
      note?: string;
      /** A file behind the link, read like an attached one (a single link in the chat). */
      attachment?: Attachment;
      /** A video link: the answer carries "Open at m:ss". */
      video?: boolean;
    }
  | { ok: false; url: string; offline?: boolean; why: string };

/** A picture behind a link: the text in it (OCR) and what it shows (the vision model). */
async function pictureText(path: string): Promise<string> {
  // Loaded when a picture link is read (it brings the model files' paths with it).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { photoTextOrNull } = require('./photo-ocr') as typeof import('./photo-ocr');
  const read = await photoTextOrNull(path);
  let seen: string | null = null;
  try {
    const r = await askLlm(DESCRIBE_PROMPT, path, () => {}, { maxTokens: 120, scratch: true });
    seen = parseDescription(r.text);
  } catch (e) {
    console.log(`[link] picture: ${errorLabel(e)}`);
  }
  return [seen ? `What the picture shows: ${seen}` : '', read ? `Text in the picture: ${read}` : '']
    .filter(Boolean)
    .join('\n');
}

/**
 * Reads one link, whatever is behind it. [inChat]: a recording or video is started as the chat's
 * attachment (read in the background); otherwise (several links, or answered while the app is
 * closed) it is named and left.
 */
async function readLink(
  url: string,
  onStatus: (line: string) => void,
  inChat: boolean,
  offRecord = false,
): Promise<LinkRead> {
  const r = await fetchLink(url, { render: renderInBrowser });
  if (!r.ok)
    return {
      ok: false,
      url,
      offline: r.reason === 'offline',
      why: linkProblem(r.reason, r.megabytes),
    };
  if (r.kind === 'page') {
    console.log(`[link] page, ${r.page.text.length} chars${r.rendered ? ', rendered' : ''}`);
    const id = youtubeId(r.page.url) ?? youtubeId(url);
    if (id && canReadVideo()) return readVideoPage(id, url, r, onStatus, inChat, offRecord);
    return { ok: true, url: r.page.url, title: r.page.title, text: r.page.text, note: r.note };
  }
  console.log(`[link] file: ${logLabel(r.type)}`);
  if ((r.type === 'audio' || r.type === 'video') && !inChat) {
    SidekickNative.deleteFile(r.path);
    return {
      ok: false,
      url,
      why: `"${r.name}" is a ${r.type === 'audio' ? 'recording' : 'video'}: send that link on its own with Sidekick open and I'll listen to it.`,
    };
  }
  onStatus(`Reading "${r.name}"…`);
  const a = await fileAttachment(r.path, r.name, r.mime || undefined, Date.now(), false);
  if (a.error) return { ok: false, url, why: a.error };
  if (a.kind === 'image' && a.path) {
    onStatus('Looking at the picture…');
    const text = await pictureText(a.path);
    SidekickNative.deleteFile(a.path);
    return text
      ? { ok: true, url: r.url, title: r.name, text }
      : { ok: false, url, why: `I couldn't make out the picture "${r.name}".` };
  }
  const note =
    unreadLine(a) ?? (a.partial ? '(The file was too long to read all of it.)' : undefined);
  return { ok: true, url: r.url, title: a.name, text: a.text ?? '', note, attachment: a };
}

let videoRowId = 0;

/** A video page read through the hidden player too (captions with times, pictures, sound). */
async function readVideoPage(
  id: string,
  url: string,
  r: { page: { url: string; title: string; text: string }; note?: string },
  onStatus: (line: string) => void,
  inChat: boolean,
  offRecord: boolean,
): Promise<LinkRead> {
  // The same row under the camera that phone videos use (LiveStatus), with a Stop that ends the read.
  const row = ++videoRowId;
  let stopped = false;
  videoReading.put({ id: row, title: r.page.title }, () => {
    stopped = true;
    try {
      SidekickNative.videoPlayerStop?.();
    } catch {
      // Already gone.
    }
  });
  let v: Awaited<ReturnType<typeof readVideoLink>>;
  try {
    v = await readVideoLink(
      url,
      { text: r.page.text, hadCaptions: r.note !== NO_CAPTIONS_NOTE },
      {
        onStatus,
        wantAudio: inChat,
        cancelled: () => stopped,
        onProgress: (progress) => videoReading.put({ id: row, progress }),
      },
    );
  } finally {
    videoReading.done(row);
  }
  if (!offRecord) await rememberVideo(id, url, r.page.title, v.kept);
  let attachment: Attachment | undefined;
  if (v.audio) {
    // No captions: its sound is listened to in the background like a shared recording.
    const at = Date.now();
    const rec = startRecording(v.audio.path, r.page.title, at);
    if (rec.recordingId)
      attachment = {
        kind: 'video',
        name: r.page.title,
        at,
        typeLabel: 'Video link',
        url,
        recordingId: rec.recordingId,
        progress: 0,
        about: v.about,
        screenText: v.screenText,
      };
    else SidekickNative.deleteFile(v.audio.path);
  }
  return {
    ok: true,
    url: r.page.url,
    title: r.page.title,
    text: v.text,
    note: v.note,
    attachment,
    video: true,
  };
}

/** The question without the addresses in it (each named "link N"); nothing left: a summary. */
function questionAbout(question: string, urls: string[]): string {
  let q = question;
  urls.forEach((u, i) => {
    q = q.split(u).join(urls.length > 1 ? `link ${i + 1}` : '');
  });
  q = q.replace(/\s+/g, ' ').trim();
  const words = urls.length > 1 ? q.replace(/link \d+/g, '').trim() : q;
  return /[\p{L}\p{N}]/u.test(words) ? q : 'Summarise this.';
}

export type LinksAnswer = SharedAnswer & {
  /** A single page's text, kept for the next question about it. */
  page?: { title: string; text: string };
  /** A file behind a single link: it becomes the chat's attachment for the next questions. */
  attach?: Attachment;
  /** The exchange was saved to memory here (a file's answer saves itself). */
  saved?: boolean;
  /** "Open at m:ss": the video link that opens at the time the answer names. */
  link?: { label: string; href: string };
  /** No link could be reached at all (no internet): the caller keeps the request for later. */
  offline?: boolean;
};

/**
 * Reads every link in [urls] (up to LINK_LIMITS.maxLinks) and answers [question] from them. One
 * link that is a file is answered like an attached file (a spreadsheet's sums worked out in
 * code, a recording read in the background). Several links are read one after the other and
 * answered as one text, each under its own heading; links that could not be read are named.
 */
async function answerLinks(
  urls: string[],
  question: string,
  onText: (full: string) => void,
  onStatus: (line: string) => void,
  offRecord: boolean,
  inChat: boolean,
): Promise<LinksAnswer> {
  const t0 = Date.now();
  const q = questionAbout(question, urls);
  const reads: LinkRead[] = [];
  for (let i = 0; i < urls.length; i++) {
    onStatus(urls.length > 1 ? `Reading link ${i + 1} of ${urls.length}…` : 'Reading the page…');
    reads.push(await readLink(urls[i], onStatus, inChat && urls.length === 1, offRecord));
    if (answerStopped()) break;
  }
  const good = reads.filter((r): r is LinkRead & { ok: true } => r.ok);
  const bad = reads.filter((r): r is LinkRead & { ok: false } => !r.ok);
  if (!good.length) {
    if (bad.length && bad.every((r) => r.offline)) return { text: '', ms: 0, offline: true };
    const text =
      bad.length === 1
        ? bad[0].why
        : bad.map((r) => `${siteOf(r.url)}: ${r.why}`).join('\n') || "I couldn't read that page.";
    onText(text);
    return { text, ms: Date.now() - t0 };
  }
  const tail: string[] = [];
  const more = urlCount(question) - urls.length;
  if (more > 0)
    tail.push(
      `(I read the first ${urls.length} links; send the other${more === 1 ? '' : 's'} separately.)`,
    );
  if (good.length === 1 && urls.length === 1) {
    const one = good[0];
    const a = one.attachment;
    if (a && (a.kind === 'sheet' || a.kind === 'audio' || a.kind === 'video') && inChat) {
      // Answered like the same file attached: exact sums, or a recording read in the background.
      const r = await answerShared(a, q, onText, onStatus, offRecord);
      return {
        ...r,
        web: [pageSource(one.url, one.title, a.text ?? '')],
        attach: { ...a, ...r.update },
        saved: true,
      };
    }
    const label = a ? docLabel(a) : `the web page "${one.title}"`;
    const r = await answerFromText(label, one.text, q, onText, onStatus);
    const notes = [one.note, ...tail].filter(Boolean);
    if (notes.length) {
      r.text = `${r.text}\n\n${notes.join('\n')}`;
      onText(r.text);
    }
    return {
      ...r,
      web: [pageSource(one.url, one.title, one.text)],
      page: a ? undefined : { title: one.title, text: one.text },
      link: (one.video && openAtLink(r.text, one.url)) || undefined,
    };
  }
  const joined = joinLinks(good.map((g) => ({ url: g.url, title: g.title, text: g.text })));
  const label = good.length === 1 ? `the web page "${good[0].title}"` : `${good.length} web links`;
  const r = await answerFromText(label, joined.text, q, onText, onStatus);
  for (const g of good) if (g.note) tail.push(`${g.title}: ${g.note}`);
  for (const c of joined.clipped)
    tail.push(`(Only the first part of "${c}" was read: it is long.)`);
  for (const b of bad) tail.push(`I couldn't read ${siteOf(b.url)}: ${b.why}`);
  if (tail.length) {
    r.text = `${r.text}\n\n${tail.join('\n')}`;
    onText(r.text);
  }
  return { ...r, web: good.map((g) => pageSource(g.url, g.title, g.text)) };
}

/** The links a queued or shared request is about: those in its words, else the one kept with it. */
const linksOf = (question: string, url?: string) => {
  const urls = urlsIn(question);
  return urls.length ? urls : url ? [url] : [];
};

/** Reads the link(s) now and answers; throws while still offline (the online queue retries). */
export async function answerPageNow(url: string, question: string): Promise<string> {
  if (!onlineAllowed() || !(await isOnline())) throw new Error('offline');
  const urls = linksOf(question, url);
  const a = await answerLinks(
    urls,
    question,
    () => {},
    () => {},
    false,
    false,
  );
  if (a.offline) throw new Error('offline');
  const sources = (a.web ?? []).map((w) => w.url);
  return sources.length ? `${a.text}\n\nSource: ${sources.join(', ')}` : a.text;
}

/**
 * A question about what is behind one or more web links (shared, or pasted in the question).
 * Online off or no internet: says so and keeps it for later (not off the record).
 */
export async function answerAboutLinks(
  urls: string[],
  question: string,
  onText: (full: string) => void,
  onStatus: (line: string) => void,
  offRecord: boolean,
  page?: { title: string; text: string },
): Promise<LinksAnswer> {
  const say = (text: string, extra: Partial<SharedAnswer> = {}) => {
    onText(text);
    return { text, ms: 0, ...extra };
  };
  const later = (why: string) =>
    offRecord
      ? say(`${why} You're off the record, so I won't keep it for later.`)
      : say(`${why} ${queueOnline('page', question, Date.now(), urls[0])}`, {
          waitingOnline: true,
        });
  if (page) {
    // A page already read (the chat's attachment): answered from the text kept.
    const a = await answerFromText(
      `the web page "${page.title}"`,
      page.text,
      questionAbout(question, urls),
      onText,
      onStatus,
    );
    return { ...a, web: [pageSource(urls[0], page.title, page.text)], page };
  }
  if (!onlineAllowed()) return later('Reading a web page needs Online (the button at the top).');
  onStatus('Reading the page…');
  if (!(await isOnline())) return later("There's no internet right now.");
  const a = await answerLinks(urls, question, onText, onStatus, offRecord, true);
  return a.offline ? later("I couldn't reach the page.") : a;
}

/** A question about one web page (the chat's page attachment). */
export const answerAboutPage = (
  url: string,
  question: string,
  onText: (full: string) => void,
  onStatus: (line: string) => void,
  offRecord: boolean,
  page?: { title: string; text: string },
) => answerAboutLinks([url], question, onText, onStatus, offRecord, page);

/**
 * The answer about an attachment. Saves the exchange in memory like a chat turn (not off the
 * record, and not for text selected in another app: that text belongs to the other app).
 */
export async function answerShared(
  a: Attachment,
  question: string,
  onText: (full: string) => void,
  onStatus: (line: string) => void,
  offRecord: boolean,
): Promise<LinksAnswer> {
  const q = question.trim() || 'Summarise this.';
  if (a.error) {
    onText(a.error);
    return { text: a.error, ms: 0 };
  }
  // Pictures with text in them (a pack): a question about a medicine or what a food holds gets the
  // fixed reply, and any other answer states nothing about such a product.
  let labelLine = '';
  if (a.kind === 'image' || a.kind === 'set') {
    const seen = a.text ?? (a.sections ?? []).map((x) => x.text).join(' ');
    if (seen.trim()) {
      labelLine = SAFE_HINT;
      const kind = await labelCheck(q, undefined, seen);
      if (kind) {
        const reply =
          kind === 'danger'
            ? supportReply({ lang: replyLang(q), country: currentRegion().country })
            : labelReply(kind, q);
        onText(reply);
        return { text: reply, ms: 0 };
      }
    }
  }
  if (a.kind === 'sheet' && a.sheets?.length)
    return answerSheet(a, a.sheets, q, onText, onStatus, offRecord);
  if (a.kind === 'video') return answerVideo(a, q, onText, onStatus, offRecord);
  if (a.kind === 'audio' && !a.text) {
    const st = a.recordingId ? recordingStatus(a.recordingId) : null;
    const pct = st && st.totalMs ? Math.round((st.doneMs / st.totalMs) * 100) : 0;
    const text = `I'm still reading the recording (${pct}%). Ask again when it's done; I'll say when.`;
    onText(text);
    return { text, ms: 0 };
  }
  if (a.kind === 'audio' && q === TRANSCRIPT_QUESTION) {
    onText(a.text!);
    return { text: a.text!, ms: 0 };
  }
  // A long PDF opened with its first pages: the rest is read now, once, and kept.
  const whole = await wholePdf(a, onStatus);
  if (Object.keys(whole).length) a = { ...a, ...whole };
  // Photos sent together and still on the phone: shown to the model again with the notes, so a
  // question of looks ("which is nicer?", "what is in each?") is answered from the pictures.
  const noteChars = (a.sections ?? []).reduce((n, x) => n + x.text.length, 0);
  const pics =
    noteChars > 6000
      ? []
      : pixelPhotos(a, (p) => {
          try {
            return SidekickNative.fileExists(p);
          } catch {
            return false;
          }
        });
  if (pics.length) {
    const t0 = Date.now();
    const seen = await askLlm(labelLine + setPhotosPrompt(q, a.sections ?? []), pics[0], onText, {
      system: SET_PHOTOS_SYSTEM,
      maxTokens: 320,
      scratch: true,
      ...(pics.length > 1 ? { images: pics.slice(1) } : {}),
    });
    const text = seen.text.trim();
    if (text) {
      onText(text);
      const done: LinksAnswer = { text, ms: Date.now() - t0 };
      const note = unreadLine(a);
      if (note) {
        done.text = `${text}\n\n${note}`;
        onText(done.text);
      }
      if (!offRecord)
        await rememberExchange(`${q} (about ${docLabel(a)})`, done.text).catch(() => {});
      return done;
    }
  }
  const r: LinksAnswer =
    a.kind === 'page' && a.url
      ? await answerAboutPage(
          a.url,
          q,
          onText,
          onStatus,
          offRecord,
          a.text ? { title: a.name, text: a.text } : undefined,
        )
      : await readAndAnswer(
          {
            what: docLabel(a),
            sections: a.sections ?? [{ label: docLabel(a), text: a.text ?? '' }],
            question: q,
          },
          onText,
          onStatus,
        );
  // Not all of it could be read (a PDF's pages, a file over the limit): the answer says so.
  const part = unreadLine(a);
  if (part) {
    r.text = `${r.text}\n\n${part}`;
    onText(r.text);
  }
  if (Object.keys(whole).length) r.update = { ...r.update, ...whole };
  if (!offRecord && a.kind !== 'selection' && !r.waitingOnline && !r.saved)
    await rememberExchange(`${q} (about ${docLabel(a)})`, r.text).catch(() => {});
  return r;
}

/**
 * The content of a file asked for about an attachment ("turn this into slides", "make a
 * calendar file of the dates in it"; save-as.ts makes the file): the attachment answered like
 * any question about it, with the shape the file's kind needs said after the request and more
 * room to write. A spreadsheet's figures are worked out exactly first (query_sheet) when the
 * request is a calculation, and written from that result. Empty when there is nothing to go on.
 */
export async function contentFromAttachment(
  a: Attachment,
  question: string,
  shape: { shape: string; rows: boolean },
  onStatus: (line: string) => void,
  offRecord: boolean,
): Promise<{ text: string; update?: Partial<Attachment> }> {
  if (a.error || ((a.kind === 'audio' || a.kind === 'video') && !a.text && !a.frames?.length))
    return { text: '' };
  const q = question.trim() || 'Put this in a file.';
  const more = { ...shape, answerTokens: FILE_TOKENS };
  const silent = () => {};
  if (a.kind === 'sheet' && a.sheets?.length) {
    onStatus('Working it out…');
    const summary = a.summary ?? sheetSummary(a.sheets);
    const worked = await answerSheetQuestion(q, a.sheets, 0, sheetAsk, new Date()).catch(
      () => null,
    );
    const room = Math.max(1000, DOC_LIMITS.singleChars - summary.length - 2);
    const rows = (a.text ?? sheetText(a.sheets)).slice(0, room);
    // A table worked out on the cells is the file's content as it is: no model writes it again.
    if (worked?.kind === 'answer' && worked.table && shape.rows)
      return { text: sheetsMarkdown([{ ...a.sheets[0], name: '', rows: worked.table }]) };
    const body =
      worked?.kind === 'answer' && !worked.sheets
        ? `${summary}\n\nWorked out exactly for this request:\n${worked.text}`
        : `${summary}\n\n${rows}`;
    return { text: (await answerFromText(docLabel(a), body, q, silent, onStatus, more)).text };
  }
  if (a.kind === 'page' && a.url) {
    const r = await answerAboutPage(
      a.url,
      `${q}\n${shape.shape}`,
      silent,
      onStatus,
      offRecord,
      a.text ? { title: a.name, text: a.text } : undefined,
    );
    return { text: r.waitingOnline ? '' : r.text };
  }
  const update: Partial<Attachment> = await wholePdf(a, onStatus);
  a = { ...a, ...update };
  let body = a.text ?? '';
  if (a.kind === 'video') {
    const frameNotes =
      a.frameNotes ?? (a.frames?.length ? await describeFrames(a.frames, onStatus) : '');
    body = videoText({ ...a, frameNotes });
    if (frameNotes !== a.frameNotes) Object.assign(update, { frameNotes, frames: [] });
  }
  if (!body.trim()) return { text: '', update };
  const r = await readAndAnswer(
    {
      what: docLabel(a),
      sections: a.sections ?? [{ label: docLabel(a), text: body }],
      question: q,
      ...more,
    },
    silent,
    onStatus,
  );
  return { text: r.stopped ? '' : r.text, update };
}

/**
 * Tokens for the content of a file written from an attachment: with the text of one reading
 * (about 2,300 tokens) it still fits the model's 4,096.
 */
const FILE_TOKENS = 1200;

/**
 * A question with a table pasted into it (shared-doc-logic.ts pastedTable): answered like an
 * attached spreadsheet, worked out exactly on the cells.
 */
export function answerPastedTable(
  pasted: { table: string; question: string },
  onText: (full: string) => void,
  onStatus: (line: string) => void,
  offRecord: boolean,
): Promise<SharedAnswer> {
  const sheet = csvSheet(pasted.table, 'Pasted table', false, '\t');
  const a: Attachment = {
    kind: 'sheet',
    name: 'Pasted table',
    at: Date.now(),
    sheets: [sheet],
    text: sheetText([sheet]),
  };
  return answerSheet(a, [sheet], pasted.question || 'Sum it up.', onText, onStatus, offRecord);
}

const remember = async (a: Attachment, q: string, text: string, offRecord: boolean) => {
  if (!offRecord) await rememberExchange(`${q} (about ${docLabel(a)})`, text).catch(() => {});
};

// The formula pass's system prompt (the tool) is kept read in: each question then reads only its
// own words and the sheet's lines (sheet-query.ts SHEET_SYSTEM). While a file is attached the
// sorter's "replies to the last exchange?" pass doesn't run: the phone keeps three prompts and
// lets the least recently used go (LlmEngine), usually that pass's, read in again once after.
const sheetAsk = async (prompt: string, system: string, maxTokens: number) =>
  (
    await askLlm(prompt, null, () => {}, {
      system,
      maxTokens,
      scratch: true,
      cacheSystem: system === SHEET_SYSTEM,
    })
  ).text;

/**
 * A question about a spreadsheet: worked out exactly with a formula (sheet-query.ts) when it is
 * a calculation; otherwise read like a document (its summary, then its cells as text).
 */
async function answerSheet(
  a: Attachment,
  sheets: Sheet[],
  q: string,
  onText: (full: string) => void,
  onStatus: (line: string) => void,
  offRecord: boolean,
): Promise<SharedAnswer> {
  const t0 = Date.now();
  if (q === SHEET_SUMMARY_QUESTION) {
    const text = a.summary ?? sheetSummary(sheets);
    onText(text);
    return { text, ms: 0 };
  }
  onStatus('Working it out…');
  const r = await answerSheetQuestion(q, sheets, 0, sheetAsk, new Date(), a.lastAsk);
  if (r.kind === 'read') {
    // Its summary (every sheet and column) and as many of its rows as fit one reading of the
    // model: read in parts, a big sheet took minutes.
    const summary = a.summary ?? sheetSummary(sheets);
    const room = Math.max(1000, DOC_LIMITS.singleChars - summary.length - 2);
    const all = a.text ?? sheetText(sheets);
    const clipped = all.length > room;
    const rows = clipped ? all.slice(0, room) : all;
    const label = clipped ? `${docLabel(a)} (its summary, then only its first rows)` : docLabel(a);
    const x = await answerFromText(label, `${summary}\n\n${rows}`, q, onText, onStatus);
    await remember(a, q, x.text, offRecord);
    return { ...x, update: { lastAsk: { q, a: x.text } } };
  }
  onText(r.text);
  await remember(a, q, r.text, offRecord);
  // The question and its answer are kept for a follow-up about the sheet ("and the least?").
  const update: Partial<Attachment> = { lastAsk: { q, a: r.text } };
  if (r.kind === 'answer' && r.sheets)
    Object.assign(update, {
      sheets: r.sheets,
      changed: true,
      summary: sheetSummary(r.sheets),
      text: sheetText(r.sheets),
    });
  // A chart asked for: drawn from the worked-out table, shown with the numbers.
  if (r.kind === 'answer' && r.chart && r.table) {
    const title = chartTitleOf(r.table);
    const spec = chartFromRows(r.table, r.chart, title);
    if (spec && drawable(spec)) {
      const drawn = await drawChart(spec, safeFileName(title, 'Chart', 'png'));
      if (drawn.kind === 'reply' && drawn.picture)
        return {
          text: r.text,
          ms: Date.now() - t0,
          update,
          chart: drawn.picture,
          links: drawn.links,
        };
    }
  }
  return { text: r.text, ms: Date.now() - t0, update };
}

/** "sum of Cost by Team": a chart's title from its table's header (values, then groups). */
const chartTitleOf = (table: Scalar[][]) => {
  const [groups, values] = (table[0] ?? []).map((c) => (typeof c === 'string' ? c.trim() : ''));
  return groups && values ? `${values} by ${groups}` : '';
};

/** The kv key that says an attached video's summary is in memory (it is saved once). */
const videoFileKey = (at: number) => `video-saved.file${at}`;

async function rememberVideoFile(a: Attachment, summary: string) {
  try {
    if (SidekickNative.kvGet(videoFileKey(a.at))) return;
    const day = new Date(a.at).toDateString().slice(4, 10);
    await addSharedFile(
      `video:file${a.at}`,
      `video "${a.name}" (attached ${day}, what it shows and says)`,
      summary,
      a.at,
    );
    SidekickNative.kvSet(videoFileKey(a.at), '1');
  } catch (e) {
    console.log(`[video] summary not kept: ${errorLabel(e)}`);
  }
}

/** A question about a video: its pictures looked at once, then answered with its speech. */
async function answerVideo(
  a: Attachment,
  q: string,
  onText: (full: string) => void,
  onStatus: (line: string) => void,
  offRecord: boolean,
): Promise<SharedAnswer> {
  if (a.recordingId && !a.text && (a.progress ?? 0) < 1) {
    const st = recordingStatus(a.recordingId);
    const pct = st && st.totalMs ? Math.round((st.doneMs / st.totalMs) * 100) : 0;
    const text = `I'm still listening to the video (${pct}%). Ask again when it's done; I'll say when.`;
    onText(text);
    return { text, ms: 0 };
  }
  if (q === TRANSCRIPT_QUESTION && a.text) {
    onText(a.text);
    return { text: a.text, ms: 0 };
  }
  let frameNotes = a.frameNotes;
  if (frameNotes === undefined && a.frames?.length)
    frameNotes = await describeFrames(a.frames, onStatus);
  let screenText = a.screenText;
  let screenVectors = a.screenVectors;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fastText = () => require('./fast-embed') as typeof import('./fast-embed');
  // The small pictures wait for the picture model (still downloading): kept for the next question.
  const pending = screenVectors === undefined && !!a.pictureFrames?.length;
  const small = pending && fastText().fastVisionReady();
  if (pending && !small)
    console.log('[video] small pictures wait: the picture model is not in yet');
  if (screenText === undefined && a.screenFrames?.length) {
    const r = await readScreenText(a.screenFrames, onStatus, !pending);
    screenText = r.text;
    if (!pending && r.vectors.length) screenVectors = r.vectors;
  }
  if (small) screenVectors = await pictureVectors(a.pictureFrames!, onStatus);
  const pictures = a.pictureFrames;
  // Where the pictures look like what is asked ("How many gates are in this video?"): the fast
  // picture search over the pictures read for their text, beside the speech and the stills.
  // The model says what the question looks for in a few words ("gates"): the search is for that
  // noun, which a picture matches better than a whole question (W4's sentence matched nothing).
  const thing = screenVectors?.length ? await pictureThing(q) : null;
  const asked = screenVectors?.length ? await fastText().embedTextFast(thing ?? q) : null;
  const neutral = asked ? await fastText().embedTextFast(NEUTRAL_QUESTION) : null;
  const seen = asked && screenVectors ? pictureMatchLine(screenVectors, asked, neutral) : '';
  if (screenVectors?.length) {
    const m = asked ? pictureMatches(screenVectors, asked, neutral) : null;
    console.log(
      `[video] picture search pictures=${screenVectors.length} query=${asked ? 'ok' : 'none'} neutral=${neutral ? 'ok' : 'none'} best=${m?.best.toFixed(3) ?? '-'} bar=${m?.bar.toFixed(3) ?? '-'} moments=${m?.moments.length ?? 0} ${seen ? 'found' : 'none stood out'}`,
    );
  }
  // A count is made by the model that can read a picture, in the pictures at the moments the
  // search found (the search alone finds where, not how many).
  // When no moment stands out but the model named a thing to find, the count is made over
  // pictures spread evenly through the video (a reply that is no number adds nothing).
  const counted =
    screenVectors && asked && pictures?.length && (seen || thing)
      ? await countInVideo(pictures, screenVectors, asked, neutral, q, onStatus, !seen)
      : '';
  const body = videoText({ ...a, frameNotes, screenText }) + (seen ? `\n\n${seen}` : '') + counted;
  if (!body.trim()) {
    const text =
      "I couldn't find anything to go on in this video: no speech, and the pictures couldn't be read.";
    onText(text);
    return {
      text,
      ms: 0,
      update: { frameNotes: frameNotes ?? '', screenText: screenText ?? '', screenFrames: [] },
    };
  }
  const r = await answerFromText(docLabel(a), body, q, onText, onStatus);
  await remember(a, q, r.text, offRecord);
  const read =
    frameNotes !== a.frameNotes || screenText !== a.screenText || screenVectors !== a.screenVectors;
  // The per-video summary: kept in the attachment for the follow-ups and in memory (once), so a
  // later chat that asks "that video I sent" finds what it was about.
  const summary = a.summary ?? videoSummary({ ...a, frameNotes, screenText });
  if (!a.summary && !offRecord) await rememberVideoFile(a, summary);
  const longNote = a.longVideo && !a.noteSaid ? `\n\n${LONG_VIDEO_NOTE}` : '';
  if (longNote) onText(r.text + longNote);
  return {
    ...r,
    text: r.text + longNote,
    update: {
      summary,
      ...(a.longVideo ? { noteSaid: true } : {}),
      ...(read
        ? {
            frameNotes,
            frames: [],
            screenText,
            screenFrames: [],
            pictureFrames: a.pictureFrames,
            screenVectors,
          }
        : {}),
    },
  };
}

/**
 * A spreadsheet with a new column, handed to the share sheet (save or send it): an Excel or
 * OpenDocument workbook as an Excel workbook with all its sheets, a CSV or pasted table as CSV.
 */
export async function shareSheet(a: Attachment): Promise<boolean> {
  const sheets = a.sheets ?? [];
  if (!sheets.length) return false;
  const as = sheetSaveAs(a.fileType);
  const base = a.name.replace(/\.[^.]+$/, '') || 'sheet';
  const file = new File(Paths.cache, `${base} (changed).${as.ext}`);
  if (file.exists) file.delete();
  file.create();
  await file.write(as.ext === 'xlsx' ? toXlsx(sheets) : toCsv(sheets[0]));
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, { mimeType: as.mime, dialogTitle: `Save ${base}` });
  record({
    tool: 'query_sheet',
    kind: 'file',
    app: 'Files',
    item: `${base} (changed).${as.ext}`,
    open: null,
    status: 'done',
    note: 'Made a changed copy of the spreadsheet and opened the share sheet to save it.',
    by: 'sidekick',
  });
  return true;
}
