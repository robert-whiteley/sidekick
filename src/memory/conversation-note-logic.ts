/**
 * Live conversation notes (docs/PLAN-v2.md): while a conversation heard with Listen on goes on, a
 * short note of who is there, topics, decisions and action items, created as soon as there is
 * anything useful and updated as more is said (actions added, changed or marked done). Pure; tested.
 */
import {
  fullTime,
  isDuplicate,
  parseWhen,
  type ProposedFollowup,
  splitWhen,
} from './followup-logic';
import { tookTurnsWithOwner } from './voices';

export { tookTurnsWithOwner, TURN_MS } from './voices';

/** A gap this long (or Listen off) ends a conversation; the next line starts a new one. */
export const NOTE_SILENCE_MS = 5 * 60_000;
/** An update runs after this many new lines, or after a short pause in the talk. */
export const NOTE_BATCH_LINES = 4;
export const NOTE_PAUSE_MS = 20_000;
/**
 * Updates of one conversation at most this often while it goes on (each is a model pass on the
 * phone that reads the whole conversation again). Was 45 s: under an hour of steady talk around
 * the phone (vc18 battery test) that was a pass nearly every tick, on top of the other passes.
 * Its end still gets a pass at once.
 */
export const NOTE_MIN_INTERVAL_MS = 3 * 60_000;
/** Lines given to the model (the phone's context is small): the start and the end. */
export const NOTE_MAX_LINES = 80;
/** A chat line about a note only while the conversation is recent; older notes are in Memory. */
export const NOTE_NOTICE_FRESH_MS = 30 * 60_000;
export const noticeWanted = (c: Conversation, now: number) => now - c.to <= NOTE_NOTICE_FRESH_MS;
/** New lines given to an update, with a few before them for context. */
export const NOTE_UPDATE_LINES = 40;
const NOTE_CONTEXT_LINES = 4;

export type HeardLine = {
  id: number;
  at: number;
  text: string;
  /** Live name or label ("Sam", "Person 3"); the owner is 'Me'. */
  who: string;
  isOwner: boolean;
  /** The voice (null: not told apart). */
  speakerId?: number | null;
  /** The voice is known to be a TV, radio or video playing, not a person. */
  broadcast?: boolean;
  /** The voice has a name (the user's, or one the app heard); else its label is a number. */
  named?: boolean;
};

export type Conversation<T extends { at: number } = HeardLine> = {
  from: number;
  to: number;
  lines: T[];
};

/**
 * Splits heard lines (oldest first) into conversations at [NOTE_SILENCE_MS] gaps. The notes and
 * the "Show conversation" panel (conversation-times-logic.ts) share it, so both break alike.
 */
export function splitConversations<T extends { at: number }>(lines: T[]): Conversation<T>[] {
  const groups: T[][] = [];
  for (const l of lines) {
    const g = groups[groups.length - 1];
    if (g && l.at - g[g.length - 1].at < NOTE_SILENCE_MS) g.push(l);
    else groups.push([l]);
  }
  return groups.map((g) => ({ from: g[0].at, to: g[g.length - 1].at, lines: g }));
}

/** Has [c] ended: a later one started, a long silence, or Listen is off. */
export const conversationEnded = (
  c: Conversation,
  isLast: boolean,
  now: number,
  listening: boolean,
) => !isLast || !listening || now - c.to >= NOTE_SILENCE_MS;

/**
 * Someone other than the owner is in it (talking alone gets no note). Voices known to be a
 * broadcast are not someone; nor, next to such voices, are lines whose voice was not told apart.
 */
export function withSomeone(c: Conversation): boolean {
  const tv = c.lines.some((l) => l.broadcast);
  return c.lines.some((l) => !l.isOwner && !l.broadcast && !(tv && l.speakerId === null));
}

// --- People or a broadcast ---

/**
 * What a stretch of heard talk is. The model says which when it reads it (KIND in every note
 * prompt, or kindPrompt alone when notes are off); code adds the part it can count: who took
 * turns with the owner.
 */
export type TalkKind = 'conversation' | 'broadcast';

const KIND =
  'Kind: conversation if these are people talking with me or around me, or broadcast if it is ' +
  'a TV, radio, video, podcast or game playing nearby (presenters, commentators, narration, ' +
  'actors, adverts)\n';

/** Asked on its own when conversation notes are off. */
export function kindPrompt(c: Conversation): string {
  return (
    'Below is what my phone heard around me (Me is me). Write one line exactly as:\n' +
    `${KIND}\n${said(sample(c.lines))}`
  );
}

/** The model's Kind line; null when it is missing or names both (the prompt echoed back). */
export function parseKind(reply: string): TalkKind | null {
  const m = /^\s*[-*•]?\s*\**kind\**\s*:\**\s*(.*)$/im.exec(reply);
  if (!m) return null;
  const broadcast = /\bbroadcast\b/i.test(m[1]);
  const conversation = /\bconversation\b/i.test(m[1]);
  if (broadcast === conversation) return null;
  return broadcast ? 'broadcast' : 'conversation';
}

/**
 * What the voices in [c] turn out to be, given the model's [kind] for it. Both signs must agree:
 * a voice is a broadcast voice only when the model called the talk a broadcast AND the voice
 * never took turns with the owner in it; it is someone the owner met only when the model called
 * it a conversation AND it did take turns with the owner. Anyone else stays as they were.
 */
export function voicesHeardAs(
  c: Conversation,
  kind: TalkKind,
): { broadcast: number[]; met: number[] } {
  const turns = tookTurnsWithOwner(c.lines);
  const ids = [
    ...new Set(c.lines.flatMap((l) => (!l.isOwner && l.speakerId != null ? [l.speakerId] : []))),
  ];
  return kind === 'broadcast'
    ? { broadcast: ids.filter((id) => !turns.has(id)), met: [] }
    : { broadcast: [], met: ids.filter((id) => turns.has(id)) };
}

/** [c] with the voices in [ids] marked as broadcast voices (after a pass found them). */
export function markBroadcast(c: Conversation, ids: number[]): Conversation {
  if (!ids.length) return c;
  return {
    ...c,
    lines: c.lines.map((l) =>
      l.speakerId != null && ids.includes(l.speakerId) ? { ...l, broadcast: true } : l,
    ),
  };
}

/** What has been done for the conversation being written up (kept between passes). */
export type LiveNote = {
  /** The conversation's first line (identifies it). */
  from: number;
  noteId: number | null;
  /** How many of its lines the note covers. */
  handled: number;
  passAt: number;
  note: ConversationNote | null;
  /** When its chat line was first shown (it stays in place as it updates). */
  postedAt: number | null;
  /** The user deleted its note: no more passes for this conversation. */
  deleted?: boolean;
};

export const freshLive = (from: number): LiveNote => ({
  from,
  noteId: null,
  handled: 0,
  passAt: 0,
  note: null,
  postedAt: null,
});

/**
 * Is a model pass due for [c]: new lines with someone else in it, and either it ended, enough new
 * lines came, or the talk paused; never more often than [NOTE_MIN_INTERVAL_MS] while it goes on.
 */
export function notePassDue(c: Conversation, live: LiveNote, now: number, ended: boolean): boolean {
  if (live.deleted || !withSomeone(c)) return false;
  const fresh = c.lines.length - live.handled;
  if (fresh <= 0) return false;
  if (ended) return true;
  if (now - live.passAt < NOTE_MIN_INTERVAL_MS) return false;
  return fresh >= NOTE_BATCH_LINES || now - c.to >= NOTE_PAUSE_MS;
}

/**
 * Who was there, by live name, the owner last ("Sam, Alex and me"): each voice by the label the
 * transcript shows ("Person (asked for bread)", people-logic speakerLabel). Lines whose voice was
 * not told apart ("Someone") are not a person of their own next to voices that were: they are
 * mostly a short word of one of them.
 */
export function peopleIn(lines: HeardLine[]): string[] {
  const out: string[] = [];
  const told = lines.some((l) => !l.isOwner && !l.broadcast && l.speakerId != null);
  for (const l of lines) {
    if (l.isOwner || l.broadcast || (told && l.speakerId == null)) continue;
    if (!out.includes(l.who)) out.push(l.who);
  }
  return out;
}

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * The note with who was there as the voices are labelled now, or null when that is unchanged: a
 * voice described or named after the note was written ("Person 3" → "Person (asked for bread)")
 * is called the same in the note as in the transcript, without a model pass.
 */
export function withPeopleNow(note: ConversationNote, c: Conversation): ConversationNote | null {
  const people = peopleIn(c.lines);
  return sameList(people, note.people) ? null : { ...note, people };
}

/**
 * [text] with the label [from] (a whole label: "Person 3" is not "Person 30", nor "Person (x)"
 * "Person (x) 2") replaced by [to].
 */
export function relabelText(text: string, from: string, to: string): string {
  if (!from || from === to) return text;
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(
    new RegExp(`(^|[^\\w])${esc}(?![\\w]| \\d)`, 'g'),
    (_m, pre: string) => `${pre}${to}`,
  );
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'someone';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function sample(lines: HeardLine[]): HeardLine[] {
  if (lines.length <= NOTE_MAX_LINES) return lines;
  const half = NOTE_MAX_LINES / 2;
  return [...lines.slice(0, half), ...lines.slice(-half)];
}

const said = (lines: HeardLine[]) =>
  lines.map((l) => `${l.who}: ${l.text.slice(0, 200)}`).join('\n');

const FORMAT =
  KIND +
  'Topics: what was talked about, separated by ;\n' +
  'Decisions: what was agreed, separated by ;, or none\n' +
  'Actions: who will do what and when, as said (like "Sam will send the deck by Friday"), ' +
  'separated by ;, or none. Add (done) after one that was said to be done.\n' +
  'Summary: one sentence.\n' +
  'Details: only if this kind of conversation has specifics worth keeping that the lines above ' +
  'miss (a dose, a price, an address, a date, a name to remember), separated by ;. Else leave ' +
  'this line out.\n' +
  'Only what was said; do not guess.';

/**
 * The model prompt: the whole conversation for a first note; for an update, the current note and
 * only the lines since (with a few before them), so each pass stays short on a phone.
 */
export function notePrompt(
  c: Conversation,
  prev: ConversationNote | null = null,
  handled = 0,
): string {
  if (!prev) {
    return (
      'Below is a conversation I am having (Me is me). Write short notes of it, in these lines:\n' +
      `${FORMAT}\n\n${said(sample(c.lines))}`
    );
  }
  const fresh = c.lines.slice(handled).slice(-NOTE_UPDATE_LINES);
  const start = Math.max(0, c.lines.length - fresh.length - NOTE_CONTEXT_LINES);
  const before = c.lines.slice(start, c.lines.length - fresh.length);
  const current = [
    `Topics: ${prev.topics.join('; ') || 'none'}`,
    `Decisions: ${prev.decisions.join('; ') || 'none'}`,
    `Actions: ${[...prev.actions, ...prev.done.map((d) => `${d} (done)`)].join('; ') || 'none'}`,
    `Summary: ${prev.summary || 'none'}`,
    ...(prev.details?.length ? [`Details: ${prev.details.join('; ')}`] : []),
  ].join('\n');
  return (
    'These are my notes of a conversation I am having (Me is me):\n' +
    `${current}\n\n` +
    (before.length ? `Said just before:\n${said(before)}\n\n` : '') +
    `Said since:\n${said(fresh)}\n\n` +
    'Rewrite the notes with what was said since: keep what still holds, change what changed, ' +
    `add what is new, in these lines:\n${FORMAT}`
  );
}

export type ConversationNote = {
  people: string[];
  topics: string[];
  decisions: string[];
  /** Still to do. */
  actions: string[];
  /** Said to be done during the conversation. */
  done: string[];
  summary: string;
  /**
   * Key specifics of this kind of conversation the other lines miss (a dose at the doctor's, a
   * price, an address, a date): the model decides what matters, there is no fixed list.
   */
  details?: string[];
};

const NONE = /^(none|n\/a|nothing|no(ne)? (decisions?|actions?)|-)\.?$/i;

function items(reply: string, label: string): string[] {
  const m = new RegExp(`^\\s*[-*•]?\\s*\\**(?:${label})\\**\\s*:\\**\\s*(.*)$`, 'im').exec(reply);
  if (!m) return [];
  return m[m.length - 1]
    .replace(/[*_`]+/g, '')
    .split(/;|\s•\s/)
    .map((s) => s.trim().replace(/[.]+$/, ''))
    .filter((s) => s.length > 1 && s.length <= 160 && !NONE.test(s))
    .slice(0, 6);
}

const DONE = /\s*\((done|completed|finished)\)\s*$/i;

/** Reads the model's four lines; people come from the voices heard, never from the model. */
export function parseNote(reply: string, c: Conversation): ConversationNote | null {
  const all = items(reply, 'Actions?(?: items?)?');
  const note: ConversationNote = {
    people: peopleIn(c.lines),
    topics: items(reply, 'Topics?'),
    decisions: items(reply, 'Decisions?'),
    actions: all.filter((a) => !DONE.test(a)),
    done: all.filter((a) => DONE.test(a)).map((a) => a.replace(DONE, '')),
    summary: items(reply, 'Summary')[0] ?? '',
  };
  const details = items(reply, 'Details?');
  if (details.length) note.details = details;
  if (!note.topics.length && !note.summary) return null;
  return note;
}

const same = (a: string, b: string) =>
  isDuplicate({ title: a, dueAt: null }, { title: b, dueAt: null });
const union = (a: string[], b: string[], max: number) => {
  const out = [...a];
  for (const x of b) if (!out.some((y) => same(x, y))) out.push(x);
  return out.slice(-max);
};

/**
 * An update's note merged with the one before: a small model often drops earlier points when it
 * rewrites, so topics, decisions and open actions it no longer lists are kept (unless now done or
 * replaced by a changed version); done ones move out of the open list.
 */
export function mergeNotes(
  prev: ConversationNote | null,
  next: ConversationNote,
): ConversationNote {
  if (!prev) return next;
  const done = union(prev.done, next.done, 8);
  const actions = union(next.actions, prev.actions, 8).filter((a) => !done.some((d) => same(a, d)));
  return {
    people: next.people,
    topics: union(prev.topics, next.topics, 8),
    decisions: union(prev.decisions, next.decisions, 6),
    actions,
    done,
    summary: next.summary || prev.summary,
    ...(prev.details?.length || next.details?.length
      ? { details: union(prev.details ?? [], next.details ?? [], 8) }
      : {}),
  };
}

/** The stored text (searchable, shown in the Timeline and on the note page). */
export function noteText(n: ConversationNote): string {
  const parts = [`Conversation with ${joinNames(n.people)}`];
  if (n.summary) parts.push(n.summary);
  if (n.topics.length) parts.push(`Topics: ${n.topics.join('; ')}`);
  if (n.decisions.length) parts.push(`Decisions: ${n.decisions.join('; ')}`);
  if (n.actions.length) parts.push(`Action items: ${n.actions.join('; ')}`);
  if (n.done.length) parts.push(`Done: ${n.done.join('; ')}`);
  if (n.details?.length) parts.push(`Details: ${n.details.join('; ')}`);
  return parts.join('\n');
}

/**
 * Action items as to-dos for the follow-up approval flow; times ("by Friday") are read from when
 * the conversation ended.
 */
export function actionFollowups(
  actions: string[],
  endedAt: number,
  noteId: number,
): ProposedFollowup[] {
  const out: ProposedFollowup[] = [];
  for (const a of actions) {
    const split = splitWhen(a);
    let title = split.rest;
    const whenText = split.whenText;
    if (title.length < 3) continue;
    title = title.charAt(0).toUpperCase() + title.slice(1);
    const when = whenText ? parseWhen(whenText, new Date(endedAt)) : null;
    const p: ProposedFollowup = {
      kind: 'todo',
      title,
      dueAt: when?.at ?? null,
      allDay: when?.allDay ?? false,
      whenText: when ? whenText.slice(0, 60) : '',
      sourceMomentId: noteId,
    };
    if (!out.some((x) => isDuplicate(p, x))) out.push(p);
  }
  return out.slice(0, 5);
}

// --- Meeting notes when asked (engine/meeting-notes.ts) ---

/**
 * A stored note's text read back (the inverse of noteText), so a note already written is
 * answered from without another model pass. Null when the text is not a note's.
 */
export function parseNoteText(text: string): ConversationNote | null {
  const lines = text.split('\n');
  const head = /^Conversation with (.+)$/.exec(lines[0] ?? '');
  if (!head) return null;
  const list = (label: string) => {
    const l = lines.find((x) => x.startsWith(`${label}: `));
    return l
      ? l
          .slice(label.length + 2)
          .split('; ')
          .filter((x) => x.length > 0)
      : [];
  };
  const labelled = /^(Topics|Decisions|Action items|Done|Details): /;
  const people = head[1]
    .split(/, | and /)
    .map((x) => x.trim())
    .filter((x) => x && x !== 'someone');
  const details = list('Details');
  return {
    people,
    topics: list('Topics'),
    decisions: list('Decisions'),
    actions: list('Action items'),
    done: list('Done'),
    summary: lines.slice(1).find((l) => !labelled.test(l)) ?? '',
    ...(details.length ? { details } : {}),
  };
}

/** The voices in [c] that are people without a name yet, by their label ("Person 2"). */
export function unnamedVoices(c: Conversation): { id: number; label: string }[] {
  const out: { id: number; label: string }[] = [];
  for (const l of c.lines) {
    if (l.isOwner || l.broadcast || l.named || l.speakerId == null) continue;
    if (!out.some((x) => x.id === l.speakerId)) out.push({ id: l.speakerId, label: l.who });
  }
  return out;
}

const clock = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * Meeting notes as the chat shows them: who and when, the summary, then decisions and action
 * items as lists (Markdown, so save_as makes a document of them). Written by code from the
 * note's parts; the model only wrote the parts.
 */
export function meetingText(n: ConversationNote, c: { from: number; to: number }): string {
  const section = (title: string, xs: string[]) =>
    xs.length ? [`**${title}**`, ...xs.map((x) => `- ${x}`)] : [];
  return [
    `**Conversation with ${joinNames([...n.people, 'me'])}** (${clock(c.from)}–${clock(c.to)})`,
    ...(n.summary ? [n.summary] : []),
    ...section('Topics', n.topics),
    ...section('Decisions', n.decisions),
    ...section('Action items', n.actions),
    ...section('Done', n.done),
    ...section('Details', n.details ?? []),
  ].join('\n');
}

/** The reminders card for a note's open action items: exactly what would be added. */
export function remindersCard(
  items: Pick<ProposedFollowup, 'title' | 'dueAt' | 'allDay'>[],
): string {
  const line = (f: (typeof items)[number]) =>
    `• ${f.title}${f.dueAt == null ? '' : ` (${fullTime(f.dueAt, f.allDay)})`}`;
  return (
    `Add ${items.length === 1 ? 'this action item' : `these ${items.length} action items`} ` +
    `to your reminders?\n${items.map(line).join('\n')}`
  );
}

/**
 * Which unnamed voice the model's words mean: the label itself, its number, or the only one
 * there is. Null when it can't be told (the reply then lists them).
 */
export function pickVoice<T extends { label: string }>(said: string, voices: T[]): T | null {
  const norm = (x: string) =>
    x
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const want = norm(said);
  const exact = voices.filter((v) => norm(v.label) === want);
  if (exact.length === 1) return exact[0];
  const no = /\d+/.exec(want)?.[0];
  if (no) {
    const byNo = voices.filter((v) => /\d+/.exec(v.label)?.[0] === no);
    if (byNo.length === 1) return byNo[0];
  }
  return voices.length === 1 ? voices[0] : null;
}
