/**
 * The chat screen's pure logic: messages, history rows, when to speak, mic tap vs hold.
 * Tested in __tests__/chat-logic-test.ts.
 */
import type { AnswerSource } from '@/engine/answer-source';
import { t, tx } from '@/i18n';
import { ANSWER_FAILED_TEXT } from '@/engine/friendly-error';
import { CARD_TYPES, type ResultCard } from '@/engine/cards';
import type { Draft } from '@/integrations/types';
import type { ChatMedia } from '@/features/media/answer-media';
import type { LeadPicture } from '@/web/lead-picture-logic';
import type { WebSource } from '@/web/lookup';
import { savedWeb } from '@/web/lookup-logic';

import type { SentFile } from './composer-attachments';
import type { TaskDone } from './TaskLine';

/** A stored moment shown in the chat (the card opens it at `momentAt`); see answer-media.ts. */
export type { ChatMedia };

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: number;
  /** Asked by voice (so the answer is spoken). */
  spoken?: boolean;
  web?: WebSource[];
  /**
   * The lead picture of the Wikipedia article the answer used, with its credit (web/
   * lead-picture.ts): shown under the answer, fetched after it with Online and the setting on.
   */
  leadPicture?: LeadPicture;
  /** The question behind the browser link ('' = no link) and the search words used. */
  webAsk?: { question: string; query?: string };
  media?: ChatMedia[];
  /**
   * The answer as a typed card (weather, a sum, a conversion, the calendar): drawn in place of
   * the words, which stay its text for copy, share, voice and history (engine/cards.ts).
   */
  card?: ResultCard;
  /** How long it thought before the first word and how long the whole answer took (ms). */
  timing?: { thoughtMs: number; answerMs: number };
  /** The note from memory the answer was drawn from: a source line under it that opens. */
  source?: AnswerSource;
  /** Which saved note [source] is, to find it again when the chat is loaded. */
  sourceRef?: NoteRef;
  /**
   * Online lookup is on and the answer could not give the facts asked for: "Look it up online"
   * under it (the last exchange only), which asks again with a web search.
   */
  lookupOffer?: boolean;
  /** A user message sent with a file from the composer: its chip, shown above the words. */
  file?: SentFile;
  /**
   * A user message shown in other words than the model got ("Ask about this" on a setting: the
   * setting's id stays out of sight): the words asked, used again by Try again.
   */
  asked?: string;
  /** Where it was asked from, for the answer only (chat-bridge.ts aboutWhere). */
  where?: string;
  /** The registry setting it was asked about, for the answer only (chat-bridge.ts Outgoing). */
  setting?: string;
  /** A phone action waiting for OK (engine/actions.ts), shown as a card under the answer. */
  draftId?: string;
  /** Said while Off the record: shown now, never saved, gone when the mode is left. */
  offRecord?: boolean;
  /**
   * A tool's quiet reply (a setting changed, an alarm set) drawn again after a restart: a faint
   * small line, not an answer bubble (it was a status line with Undo when it happened).
   */
  info?: boolean;
  /**
   * The status line (its notice's key) that says the same with Undo on it: the faint line shows
   * once that has gone, so the chat never says it twice.
   */
  after?: string;
  /** The answer is still being written. */
  pending?: boolean;
  /** Stop (or Send now) ended the answer: what was written is kept, marked as stopped. */
  stopped?: boolean;
  /** An answer about text selected in another app: Replace in the app / Copy / Share under it. */
  textResult?: boolean;
  /** The saved exchange this message belongs to (a model answer): Edit / Try again take it back. */
  momentId?: number;
  /** A picture Sidekick drew: its description, for the Report button under it. */
  picture?: { prompt: string };
  /** A button under the answer that opens a screen in the app (open: a found original). */
  link?: { label: string; href: string; open?: string; hint?: string };
  /** A task handed off from this reply: its one element (TaskChip.tsx), beside the handoff words. */
  task?: { id: string };
  /** A task that ended or needs the user: its compact line above the answer (TaskLine.tsx). */
  taskDone?: TaskDone;
  /** What the reply added or found in another app: a button each, opening it there. */
  links?: { label: string; open: string }[];
  /**
   * The answer failed or stalled: a plain line in the bubble with Retry (friendly-error.ts;
   * the technical cause only goes to the local log).
   */
  failed?: { message: string };
  /**
   * Try again kept the earlier answers: every version of this answer, oldest first, and which
   * one is shown ([version]; the bubble's other fields are that version). ‹ 2/2 › flips them.
   */
  versions?: AnswerVersion[];
  version?: number;
  /**
   * The request held several things to do and this is the reply to one of them: which, and that
   * part in the user's words (shown above the reply, so each result is seen with its request).
   */
  part?: { index: number; of: number; question: string };
};

/** One version of an answer: what the bubble shows for it. */
export type AnswerVersion = Pick<
  ChatMessage,
  | 'text'
  | 'web'
  | 'webAsk'
  | 'media'
  | 'link'
  | 'links'
  | 'card'
  | 'stopped'
  | 'failed'
  | 'source'
  | 'lookupOffer'
>;

const VERSION_FIELDS = [
  'text',
  'web',
  'webAsk',
  'media',
  'link',
  'links',
  'card',
  'stopped',
  'failed',
] as const;

/** The version an answer shows now. */
export function shownVersion(m: ChatMessage): AnswerVersion {
  const v: AnswerVersion = { text: m.text };
  for (const k of VERSION_FIELDS) if (m[k] !== undefined) Object.assign(v, { [k]: m[k] });
  return v;
}

/** The answer's versions, the shown one as it is now ([m] alone when it has only one). */
export function versionsOf(m: ChatMessage): AnswerVersion[] {
  if (!m.versions?.length) return [shownVersion(m)];
  const i = Math.min(Math.max(m.version ?? m.versions.length - 1, 0), m.versions.length - 1);
  return m.versions.map((v, j) => (j === i ? shownVersion(m) : v));
}

/**
 * Try again on [reply]: the versions it keeps for the new answer (which comes after them). A
 * failed or empty attempt is not kept, nor a picture (its answer is the picture, saved apart).
 */
export function keptVersions(reply: ChatMessage): AnswerVersion[] {
  if (reply.picture || reply.offRecord) return [];
  return versionsOf(reply).filter((v) => !v.failed && v.text.trim());
}

/** [m] showing its version [i] (the same message when there is no such version). */
export function withVersion(m: ChatMessage, i: number): ChatMessage {
  const all = versionsOf(m);
  if (all.length < 2 || i < 0 || i >= all.length || i === (m.version ?? all.length - 1)) return m;
  const next: ChatMessage = { ...m, versions: all, version: i };
  for (const k of VERSION_FIELDS) delete next[k];
  return { ...next, ...all[i] };
}

/** What a failed answer says in its bubble (friendly-error.ts). */
export const FAILED_TEXT = ANSWER_FAILED_TEXT;

/** The chat's last question and its answer, when Edit / Try again may replace them. */
export type Exchange = { question: ChatMessage; reply: ChatMessage };

/**
 * Edit and Try again work on the last exchange only, so the one continuous chat stays
 * consistent: a model answer that was saved (not a rule's reply, a draft or Off the record),
 * or one that failed or stalled (nothing was saved, so there is nothing to take back), finished,
 * to a question without a photo (the photo can't be taken again).
 */
export function lastExchange(msgs: ChatMessage[]): Exchange | null {
  const reply = msgs.at(-1);
  const question = msgs.at(-2);
  if (!reply || !question || reply.role !== 'assistant' || question.role !== 'user') return null;
  if (reply.pending || reply.draftId) return null;
  if (!reply.failed && (reply.momentId == null || reply.offRecord)) return null;
  if (question.media?.length || !question.text.trim()) return null;
  return { question, reply };
}

/** Removes an exchange's two bubbles (it is being asked again). */
export const withoutExchange = (msgs: ChatMessage[], x: Exchange) =>
  msgs.filter((m) => m.id !== x.question.id && m.id !== x.reply.id);

/**
 * The messages of the exchange [id] belongs to: a question with the answer right after it, or an
 * answer with the question right before it (several bubbles of one request are other exchanges'
 * business: only the adjacent pair goes). Empty when [id] is not in [msgs].
 */
export function exchangeOf(msgs: ChatMessage[], id: string): ChatMessage[] {
  const i = msgs.findIndex((m) => m.id === id);
  if (i < 0) return [];
  const m = msgs[i];
  if (m.role === 'user') return msgs[i + 1]?.role === 'assistant' ? [m, msgs[i + 1]] : [m];
  return msgs[i - 1]?.role === 'user' ? [msgs[i - 1], m] : [m];
}

/** The finished question and answer pairs on screen, oldest first (to write the summary again). */
export function exchangesShown(msgs: ChatMessage[]): { q: string; a: string; at: number }[] {
  const out: { q: string; a: string; at: number }[] = [];
  msgs.forEach((m, i) => {
    const q = msgs[i - 1];
    if (m.role === 'assistant' && q?.role === 'user' && !m.pending && !m.failed && m.text && q.text)
      out.push({ q: q.text, a: m.text, at: m.at });
  });
  return out;
}

/** How many past exchanges the chat shows when it opens (and loads each time it is scrolled to the top). */
export const HISTORY_EXCHANGES = 30;

/**
 * The first page drawn at open: the latest exchanges only (about 20 bubbles), so the chat shows
 * at once; the rest of a page of [HISTORY_EXCHANGES] follows when the chat is idle.
 */
export const FIRST_HISTORY_EXCHANGES = 10;

/**
 * Where older history continues from: the oldest saved exchange on screen (undefined: none, so
 * there is nothing older to load).
 */
export function oldestSavedAt(msgs: ChatMessage[]): number | undefined {
  let oldest: number | undefined;
  for (const m of msgs)
    if (m.momentId != null && (oldest === undefined || m.at < oldest)) oldest = m.at;
  return oldest;
}

/** Scroll position of the chat, as a ScrollView reports it. */
export type ScrollMetrics = { offsetY: number; contentHeight: number; viewHeight: number };

/** Within this many points of the end, the chat counts as at the bottom (and follows the answer). */
export const NEAR_BOTTOM_PT = 80;
/** Within this many points of the top, older history is loaded. */
export const NEAR_TOP_PT = 120;

export const nearBottom = (s: ScrollMetrics, slack = NEAR_BOTTOM_PT) =>
  s.contentHeight - s.viewHeight - s.offsetY <= slack;

export const nearTop = (s: ScrollMetrics, slack = NEAR_TOP_PT) => s.offsetY <= slack;

/**
 * The screen-reader line when an answer finishes: the answer itself if short, else that it is
 * ready. Nothing when Sidekick reads it out anyway (two voices at once).
 */
export const ANNOUNCE_MAX_CHARS = 300;
export function finishedAnnouncement(text: string, spokenAloud: boolean): string {
  const said = text.trim();
  if (!said || spokenAloud) return '';
  if (said.length > ANNOUNCE_MAX_CHARS) return t('Answer ready');
  return t('Answer: {text}', { text: said });
}

/** A press on the mic shorter than this is a tap: listen until tapped again. */
export const MIC_TAP_MS = 350;

/** A mic press that started at `startedAt` and ends now was a tap. */
export const isMicTap = (startedAt: number, now = Date.now()) => now - startedAt < MIC_TAP_MS;

/**
 * How a dictation ends. `send`: the Send arrow the mic turned into was tapped: it stops and sends
 * the field (what was typed and everything heard). `release`: a held mic was let go (like ChatGPT's
 * press-and-hold and WhatsApp's voice notes): sent too, but only when something was heard.
 * `keep`: Stop dictating, the pause setting, a finger slid off a held mic, or the safety limit:
 * the words stay in the field to edit or send.
 */
export type DictationEnd = 'send' | 'release' | 'keep';

/**
 * Sending waits this long at most for the recogniser's final text (it settles the last words);
 * past it, what was heard so far is sent. A long dictation is settled while it runs (PttCut.kt),
 * so the final text normally comes well within this.
 */
export const DICTATION_FINAL_WAIT_MS = 5000;

/** [p]'s value, or null when it takes longer than [ms]. */
export function withinMs<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Where a finger is on the screen (dp). */
export type Point = { x: number; y: number };

/**
 * Sliding the finger this far (dp) from where a hold on the mic began, before letting go, cancels
 * the send (WhatsApp's slide to cancel): what was heard stays in the field.
 */
export const SLIDE_CANCEL_DP = 60;

export const slidOff = (from: Point, to: Point) =>
  Math.hypot(to.x - from.x, to.y - from.y) > SLIDE_CANCEL_DP;

/**
 * Dictation into the composer (the chat's mic, like ChatGPT's): the words heard so far stream into
 * the field after what was already there; how it ends (DictationEnd) says whether they are sent.
 * `base`: the field when dictation started (or when it was last edited by hand); `skip`: how many
 * heard words are already part of `base` (typed edits mid-dictation keep them); `heard`: the
 * recogniser's latest text for the whole clip (each partial is the whole clip so far).
 */
export type Dictation = { base: string; skip: number; heard: string };

/**
 * Tap-to-talk dictation listens until the mic is tapped again: no pause or silence ends it. This
 * is only the limit for a mic left on by mistake; what was heard stays in the field. (1.0.1 ended
 * a tapped mic after 12 s, which cut spoken messages off mid-sentence.)
 */
export const DICTATION_MAX_MS = 10 * 60_000;

/**
 * Hands-free (driving / walking): a tap on the mic button also listens until tapped again, and
 * what was said is asked. Its limit is shorter, as nothing shows on a screen nobody looks at.
 * The headset button, tile, widget and assistant keep their short one (HANDS_FREE_MAX_MS).
 */
export const MIC_TAP_MAX_MS = 2 * 60_000;

/**
 * "Stop listening by itself when I pause" (a setting, off by default): a tapped mic ends once no
 * new word has been heard for this long. The live words come in steps (each is a fresh decode of
 * the clip so far, which takes a moment on a slow phone), so the pause has to be clearly longer
 * than one step.
 */
export const PAUSE_STOP_MS = 4000;
/** With that setting on and nothing heard at all, the mic ends after this long. */
export const SILENT_STOP_MS = 10_000;

/** Whether a tapped mic has been quiet long enough to end by itself (only with the setting on). */
export function pausedLongEnough(o: {
  startedAt: number;
  /** When the heard words last changed; null while nothing was heard. */
  lastWordAt: number | null;
  now: number;
  /** Voice chat ends a turn on a shorter pause (VOICE_PAUSE_MS), once words were heard. */
  voiceChat?: boolean;
}): boolean {
  return o.lastWordAt === null
    ? o.now - o.startedAt >= SILENT_STOP_MS
    : o.now - o.lastWordAt >= (o.voiceChat ? VOICE_PAUSE_MS : PAUSE_STOP_MS);
}

/**
 * Voice chat without the native mic (iPhone): a turn ends this long after the last new word. It
 * was PAUSE_STOP_MS (4 s) plus up to half a second of polling before the answer began: most of
 * the ~10 s from speech to first word (phone, build 32). Not shorter: a breath inside a
 * sentence is about a second.
 */
export const VOICE_PAUSE_MS = 1400;

/**
 * A dictation (the composer's mic, words into the field) ends by itself when quiet, whatever the
 * "stop when I pause" setting says: on 8 Dec a dictation that nobody ended ran its whole 10
 * minutes and wrote about 500 characters of room talk into the field. The words stay to edit.
 */
export const DICTATION_IDLE_MS = 30_000;
/** With no word heard at all since it began, a dictation ends sooner. */
export const DICTATION_NO_WORDS_MS = 15_000;

/** What can open a dictation: only a person's own action (a press of the mic, a screen reader's activate). */
export type DictationTrigger = 'mic-press' | 'mic-activate' | 'assist-entry';

/** Whether a dictation has been quiet long enough to end. */
export function dictationIdle(o: {
  startedAt: number;
  lastWordAt: number | null;
  now: number;
}): boolean {
  return o.lastWordAt === null
    ? o.now - o.startedAt >= DICTATION_NO_WORDS_MS
    : o.now - o.lastWordAt >= DICTATION_IDLE_MS;
}

const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean);

export const startDictation = (field: string): Dictation => ({ base: field, skip: 0, heard: '' });

/** The field's text with `heard` (the whole clip so far) after what was there before. */
export function dictationText(d: Dictation, heard: string): string {
  const said = d.skip ? wordsOf(heard).slice(d.skip).join(' ') : heard.trim();
  if (!said) return d.base;
  if (!d.base.trim()) return said;
  return /\s$/.test(d.base) ? `${d.base}${said}` : `${d.base} ${said}`;
}

/**
 * The user edited the field while dictating: their text is the new base, and the words heard so
 * far are not added again; later words go after it.
 */
export const editedDuringDictation = (d: Dictation, typed: string): Dictation => ({
  base: typed,
  skip: Math.max(d.skip, wordsOf(d.heard).length),
  heard: d.heard,
});

const QA = /^Q: ([\s\S]*?)\nA: ([\s\S]*)$/;

/** One saved exchange ("Q: …\nA: …", kind 'answer' or 'photo') → the user and assistant bubbles. */
export function exchangeToMessages(row: {
  id: number;
  at: number;
  kind?: string;
  text: string;
  photoPath?: string | null;
  /** The answer's result card as saved (JSON), drawn again here. */
  card?: string | null;
  /** What the reply showed besides its words as saved (JSON): see [Shown]. */
  shown?: string | null;
  /** The saved note [Shown.source] names, as it reads now (chat-history.ts); none: deleted. */
  source?: AnswerSource;
}): ChatMessage[] {
  const m = QA.exec(row.text);
  if (!m) return [];
  const shown = parseShown(row.shown);
  const media: ChatMedia[] | undefined = row.photoPath
    ? [{ momentAt: row.at, kind: 'photo', path: row.photoPath }]
    : undefined;
  // A picture Sidekick drew sits under its answer; a photo the user sent, with the question.
  if (row.kind === 'picture')
    return [
      { id: `h${row.id}q`, role: 'user', text: m[1], at: row.at, momentId: row.id },
      {
        id: `h${row.id}a`,
        role: 'assistant',
        text: m[2],
        at: row.at,
        // momentAt 0: a file of its own, so no camera frames from that time are shown with it.
        media: row.photoPath ? [{ momentAt: 0, kind: 'photo', path: row.photoPath }] : undefined,
        picture: { prompt: m[1] },
        momentId: row.id,
      },
    ];
  const user: ChatMessage = {
    id: `h${row.id}q`,
    role: 'user',
    text: m[1],
    at: row.at,
    media,
    momentId: row.id,
  };
  // A quiet reply was a status line with no bubble: a faint line here, and none when it had no words.
  if (shown?.quiet)
    return [
      user,
      ...(m[2].trim()
        ? [
            {
              id: `h${row.id}a`,
              role: 'assistant' as const,
              text: m[2],
              at: row.at,
              info: true,
              momentId: row.id,
            },
          ]
        : []),
    ];
  return [
    user,
    {
      id: `h${row.id}a`,
      role: 'assistant',
      text: m[2],
      at: row.at,
      momentId: row.id,
      ...(savedCard(row.card) ? { card: savedCard(row.card) } : {}),
      ...(shown?.draft ? { draftId: shown.draft.id } : {}),
      ...(shown?.link ? { link: shown.link } : {}),
      ...(shown?.links?.length ? { links: shown.links } : {}),
      ...(shown?.media?.length ? { media: shown.media } : {}),
      ...(keptPicture(shown?.leadPicture) ? { leadPicture: shown!.leadPicture } : {}),
      ...(keptWeb(shown?.web).length ? { web: keptWeb(shown?.web) } : {}),
      ...(typeof shown?.webAsk?.question === 'string' ? { webAsk: shown.webAsk } : {}),
      ...(shown?.lookupOffer ? { lookupOffer: true } : {}),
      ...(shown?.source && row.source ? { source: row.source, sourceRef: shown.source } : {}),
      ...(typeof shown?.task?.id === 'string' ? { task: { id: shown.task.id } } : {}),
      ...(shown?.stopped ? { stopped: true } : {}),
    },
  ];
}

/** A saved lead picture, when every part the chat draws is there (a picture never lacks its credit). */
function keptPicture(p: LeadPicture | undefined): p is LeadPicture {
  return (
    !!p &&
    (['path', 'title', 'author', 'licence', 'page'] as const).every(
      (k) => typeof p[k] === 'string' && p[k].length > 0,
    )
  );
}

/** The saved sources the list can draw. */
const keptWeb = (web: unknown): WebSource[] =>
  Array.isArray(web)
    ? web.filter(
        (s: Partial<WebSource> | null): s is WebSource =>
          !!s && [s.name, s.title, s.url].every((x) => typeof x === 'string'),
      )
    : [];

/** A saved note an answer was drawn from, by its id. */
export type NoteRef = { moment: number } | { fact: number };

/** What a reply showed besides its words, kept with the saved reply (memory/store.ts). */
export type Shown = {
  /** A status line with no bubble. */
  quiet?: boolean;
  /** The draft card under it, as it last was. */
  draft?: Draft;
  link?: ChatMessage['link'];
  links?: ChatMessage['links'];
  /** Files it made (a picture, an edited photo), not stored moments. */
  media?: ChatMedia[];
  /** The Wikipedia article's picture with its credit, kept once it came (web/lead-picture.ts). */
  leadPicture?: LeadPicture;
  /** The web sources, without their text. */
  web?: WebSource[];
  /** "Search the web" under it. */
  webAsk?: ChatMessage['webAsk'];
  /** "Look it up online" under it (drawn on the last exchange only). */
  lookupOffer?: boolean;
  /** The note from memory it was drawn from. */
  source?: NoteRef;
  /** The task it handed off. */
  task?: { id: string };
  /** The answer was cut off by Stop. */
  stopped?: boolean;
};

/**
 * What of [m] is kept with its saved exchange, to be drawn again when the chat is loaded. Not
 * kept, as it would be wrong later: Replace for text selected in another app (that app has moved
 * on), Retry on a failure, the voice's mute button. The draft card is kept by draft-keep.ts, and
 * comes back as not sent when it was still waiting.
 */
export function shownOf(m: Partial<ChatMessage>): Shown {
  return {
    ...(m.web?.length ? { web: savedWeb(m.web) } : {}),
    ...(m.webAsk?.question ? { webAsk: m.webAsk } : {}),
    ...(m.lookupOffer ? { lookupOffer: true } : {}),
    ...(m.sourceRef ? { source: m.sourceRef } : {}),
    ...(m.link ? { link: m.link } : {}),
    ...(m.links?.length ? { links: m.links } : {}),
    ...(m.media?.length ? { media: m.media } : {}),
    ...(m.leadPicture ? { leadPicture: m.leadPicture } : {}),
    ...(m.task ? { task: m.task } : {}),
    ...(m.stopped ? { stopped: true } : {}),
  };
}

export function parseShown(raw: string | null | undefined): Shown | undefined {
  if (!raw) return undefined;
  try {
    const s = JSON.parse(raw) as Shown | null;
    return s && typeof s === 'object' ? s : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A saved draft card as it shows after a restart. One that was still waiting for OK can never be
 * sent now (nothing holds it), so it reads as not sent; every other state stays as it ended. One
 * that came back with a backup is held in the outbox until the person taps it, so it stays open.
 */
export function restoredDraft(d: Draft): Draft {
  if (d.status !== 'draft' || d.held) return d;
  return { ...d, status: 'cancelled', note: t('not sent'), sendAt: undefined };
}

/** A saved card, when it reads as one this build draws; anything else shows the words. */
function savedCard(raw: string | null | undefined): ResultCard | undefined {
  if (!raw) return undefined;
  try {
    const c = JSON.parse(raw) as { type?: unknown };
    return CARD_TYPES.includes(c?.type as ResultCard['type']) ? (c as ResultCard) : undefined;
  } catch {
    return undefined;
  }
}

/** Saved rows come newest first; the chat reads oldest first. */
export function historyToMessages(rows: Parameters<typeof exchangeToMessages>[0][]): ChatMessage[] {
  return [...rows].sort((a, b) => a.at - b.at || a.id - b.id).flatMap(exchangeToMessages);
}

/**
 * Voice in, voice out: an answer is spoken when the question was spoken or headphones are on,
 * unless spoken answers are switched off in Settings.
 */
export function shouldSpeak(o: { spoken: boolean; headphones: boolean; enabled: boolean }) {
  return o.enabled && (o.spoken || o.headphones);
}

/** Whether a reply in [msgs] handed off task [taskId] (it carries that task's element). */
export const handedOffHere = (msgs: readonly Pick<ChatMessage, 'task'>[], taskId: string) =>
  msgs.some((m) => m.task?.id === taskId);

/** A photo the user posted in this chat: shown in their bubble, so never pasted into an answer. */
export type PostedPhoto = { path: string; at: number };

/** The photos in the user's own bubbles (taken or uploaded), with when each was sent. */
export function postedPhotos(
  msgs: readonly Pick<ChatMessage, 'role' | 'media' | 'at'>[],
): PostedPhoto[] {
  return msgs.flatMap((m) =>
    m.role === 'user'
      ? (m.media ?? [])
          .filter((x) => x.kind === 'photo' && x.path)
          .map((x) => ({ path: x.path!, at: m.at }))
      : [],
  );
}

const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1);
/** The stored copy of a sent photo is saved within moments of it being sent. */
const SAME_PHOTO_MS = 30_000;

/** Whether [m] is a photo the user already posted in this chat (same file, or its stored copy). */
const isPosted = (m: ChatMedia, posted: readonly PostedPhoto[]) =>
  m.kind === 'photo' &&
  posted.some(
    (p) =>
      p.path === m.path ||
      (!!m.path && baseName(p.path) === baseName(m.path)) ||
      (m.momentAt > 0 && Math.abs(m.momentAt - p.at) <= SAME_PHOTO_MS),
  );

/** [media] without the photos the user already posted in this chat. */
export const withoutPosted = (media: ChatMedia[], posted: readonly PostedPhoto[]) =>
  media.filter((m) => !isPosted(m, posted));

/**
 * The stored moments an answer showed: the saved photo it re-read, plus any the engine gives. A
 * photo the user posted in this chat is never among them (it is already on screen above the
 * answer); only a photo recalled from memory or search is shown.
 */
export function mediaForAnswer(
  r: {
    usedPhoto: string | null;
    sources: { at: number; photoPath: string | null }[];
    media?: ChatMedia[];
  },
  posted: readonly PostedPhoto[] = [],
): ChatMedia[] | undefined {
  const out: ChatMedia[] = withoutPosted(r.media ?? [], posted);
  if (r.usedPhoto && !out.some((m) => m.path === r.usedPhoto)) {
    const src = r.sources.find((s) => s.photoPath === r.usedPhoto);
    const m: ChatMedia | null = src ? { momentAt: src.at, kind: 'photo', path: r.usedPhoto } : null;
    if (m && !isPosted(m, posted)) out.push(m);
  }
  return out.length ? out : undefined;
}

/** Leaving Off the record: what was said in it disappears. */
export const withoutOffRecord = <T extends { offRecord?: boolean }>(msgs: T[]) =>
  msgs.filter((m) => !m.offRecord);

/** Replaces the message with `id` (no-op when it is gone). */
export const patchMessage = (msgs: ChatMessage[], id: string, patch: Partial<ChatMessage>) =>
  msgs.map((m) => (m.id === id ? { ...m, ...patch } : m));

/**
 * The answer is over: no bubble may still show it being written. One left pending (a part of a
 * request with several things that ended with no result, a path that missed its patch) kept its
 * pulsing dot animating on the UI thread every frame for good, also once scrolled out of sight,
 * where it draws nothing. That fits the idle measure on vc16 (main thread 4.8 s of CPU a minute,
 * no frame drawn, the JS thread almost still). An empty one is marked stopped, like an answer
 * stopped before its first word. The same array when nothing was pending (no re-render).
 */
export function settlePending(msgs: ChatMessage[]): ChatMessage[] {
  if (!msgs.some((m) => m.pending)) return msgs;
  return msgs.map((m) =>
    m.pending
      ? { ...m, pending: false, ...(m.text.trim() || m.failed ? {} : { stopped: true }) }
      : m,
  );
}

/** Status line for the words heard so far: the last few words, so a long question still fits. */
export function partialStatus(text: string, maxWords = 14): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return t('Listening…');
  const shown = words.length > maxWords ? `…${words.slice(-maxWords).join(' ')}` : words.join(' ');
  return `“${shown}…”`;
}

/**
 * Talking over an answer stops it; what is said next is the next question. If nothing comes
 * within this long (the words were cut off, too short or not heard), the chat says so.
 */
export const BARGE_WAIT_MS = 15_000;

export const NOT_HEARD_AFTER_BARGE = tx(
  "I stopped to listen, but didn't catch what you said. Please say it again.",
);

/**
 * Nothing was heard after talking over the answer [replyId]: its empty bubble (stopped before a
 * word) gets the plain line; a part-answer is kept and the line follows it as its own message.
 */
export function quietAfterBargeIn(
  msgs: ChatMessage[],
  replyId: string | null,
  at: number,
): ChatMessage[] {
  const reply = replyId ? msgs.find((m) => m.id === replyId) : undefined;
  if (reply && !reply.text.trim())
    return patchMessage(msgs, reply.id, { text: t(NOT_HEARD_AFTER_BARGE), pending: false });
  return [...msgs, { id: `a${at}b`, role: 'assistant', text: t(NOT_HEARD_AFTER_BARGE), at }];
}

/** The memory tick's wait while the app is open: 30 s after work, up to 2 min while idle. */
export const MEMORY_TICK_MS = 30_000;
export const MEMORY_TICK_IDLE_MAX_MS = 120_000;

/**
 * The wait before the next memory tick: back to 30 s when the last one moved anything (heard
 * lines, imports, vectors), else twice the last wait up to 2 min. Heard lines also arrive by
 * their own event, so an idle phone needn't check every 30 s (idle use, phone check 30 Nov).
 */
export function nextMemoryTickMs(lastMs: number, didWork: boolean): number {
  if (didWork) return MEMORY_TICK_MS;
  return Math.min(Math.max(lastMs, MEMORY_TICK_MS) * 2, MEMORY_TICK_IDLE_MAX_MS);
}

/**
 * A stretch of the chat as text, for Share: from the message [fromId] (or the start) to the end,
 * who said what in order, with a line for each new day. Answers still being written, failed ones
 * and what was said Off the record are left out. [rich]: headings and bold names, for a PDF made
 * from it (files/doc-blocks.ts); plain otherwise.
 */
export function chatAsText(msgs: ChatMessage[], fromId?: string, rich = false): string {
  const start = fromId
    ? Math.max(
        0,
        msgs.findIndex((m) => m.id === fromId),
      )
    : 0;
  const out: string[] = [];
  let day = '';
  for (const m of msgs.slice(start)) {
    const text = m.text.trim();
    if (!text || m.pending || m.failed || m.offRecord) continue;
    const d = new Date(m.at).toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    if (d !== day) {
      day = d;
      out.push(rich ? `## ${d}` : d);
    }
    const who = m.role === 'user' ? 'You' : 'Sidekick';
    out.push(rich ? `**${who}:** ${text}` : `${who}: ${text}`);
  }
  return out.join('\n\n');
}

/** How many messages [chatAsText] would share from [fromId]. */
export function sharedCount(msgs: ChatMessage[], fromId?: string): number {
  const start = fromId
    ? Math.max(
        0,
        msgs.findIndex((m) => m.id === fromId),
      )
    : 0;
  return msgs.slice(start).filter((m) => m.text.trim() && !m.pending && !m.failed && !m.offRecord)
    .length;
}

/**
 * "Thought 7 s · answered in 12 s": the details line of the long-press menu, so the times are
 * there on demand and never in the bubble. Undefined when nothing was timed (a card, history).
 */
export function timingLine(timing?: { thoughtMs: number; answerMs: number }): string | undefined {
  if (!timing || !(timing.answerMs > 0)) return undefined;
  const secs = (ms: number) => (ms < 950 ? '<1' : String(Math.round(ms / 1000)));
  const n = secs(timing.answerMs);
  return timing.thoughtMs > 0
    ? `${t('Thought {n} s', { n: secs(timing.thoughtMs) })} · ${t('answered in {n} s', { n })}`
    : t('Answered in {n} s', { n });
}
