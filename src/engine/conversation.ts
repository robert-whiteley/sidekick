/**
 * One continuous conversation (docs/PLAN-v2.md, Chat). The model keeps every turn in its chat; when
 * the chat grows past a budget, after a long idle gap, or at a natural end ("I'm going out"), the
 * older turns are compacted into a running summary and a fresh chat starts whose system prompt
 * holds that summary, with the last turns after it as the turns they were (real user and model
 * messages, word for word). Pure logic; tested.
 */

import type { ChatTurn } from '../../modules/sidekick-native';
import { questionPart } from './prompts';
import { errorLabel } from './log';

/** How long after Sidekick stops talking a new question still counts as a spoken follow-up (Turns.kt). */
export const FOLLOW_UP_MS = 8000;
/** No question for this long: the older turns are compacted. */
export const IDLE_COMPACT_MS = 10 * 60_000;
/** Turns always kept word for word after a compaction or a restart of the model's chat. */
export const KEEP_VERBATIM = 2;
/**
 * The share of the chat budget that turns kept word for word may fill. A fixed two turns lost a
 * story after two questions about it: every later question about a detail was refused, since a
 * 120-word summary of the whole chat can't hold a story's details (phone chat, 27–28 Nov).
 */
export const VERBATIM_SHARE = 0.4;
/** Turns kept (as text) for after a restart; older ones are in the summary and in memory. */
export const MAX_SAVED_TURNS = 12;
/** Rough size: about four characters per token. */
export const CHARS_PER_TOKEN = 4;

/**
 * Recommended chat size before compacting, in tokens, by phone memory. Each kept token costs memory
 * and slows every later answer's reading, so small phones compact sooner. Settings may override.
 */
export function historyBudgetTokens(totalRamMb: number): number {
  if (totalRamMb > 0 && totalRamMb <= 4500) return 1500;
  if (totalRamMb <= 8500) return 2500;
  // Not more: the window is 4,096 tokens whatever the RAM, and the summaries, the system prompt
  // and the answer's room come out of it (a budget of 4,000 was never reachable: see HARD_LIMIT_TOKENS).
  return 3000;
}

/** The chat budget when the phone's memory isn't known (a mid-size phone). */
export const DEFAULT_BUDGET_TOKENS = 2500;

export const tokensOf = (chars: number) => Math.ceil(chars / CHARS_PER_TOKEN);

/** Tokens of turns a fresh chat may hold word for word, for a chat budget. */
export const verbatimTokens = (budgetTokens: number) => Math.round(budgetTokens * VERBATIM_SHARE);

/**
 * How many of the newest [turns] a fresh chat holds word for word: the last [KEEP_VERBATIM]
 * whatever their size, and older ones while they all fit in [keepTokens] (at most
 * [MAX_SAVED_TURNS]).
 */
export function verbatimCount(turns: Turn[], keepTokens: number): number {
  let n = 0;
  let size = 0;
  for (let i = turns.length - 1; i >= 0; i--) {
    size += tokensOf(turns[i].q.length + turns[i].a.length);
    if (n >= MAX_SAVED_TURNS || (n >= KEEP_VERBATIM && size > keepTokens)) break;
    n++;
  }
  return n;
}

/**
 * The model's chat may never grow past this (LiteRT-LM's default window on Gemma 4 E2B is 4096
 * tokens; past it every later question fails with "context window is full"). Compaction normally
 * keeps the chat far below, but its summary runs in the background and a question stops it, so in a
 * quick back-and-forth it can keep losing: then the next question starts a fresh chat from the
 * running summary and the last turns instead.
 */
/** The model's window in tokens (LiteRT-LM's default for Gemma 4 E2B; docs/decisions/0010). */
export const WINDOW_TOKENS = 4096;
export const HARD_LIMIT_TOKENS = WINDOW_TOKENS - 696;
/** Room kept for the answer itself. */
export const ANSWER_RESERVE_TOKENS = 450;
/** The summary pass reads at most this much of the older turns (newest kept); older ones are in memory. */
export const SUMMARY_INPUT_CHARS = 6000;

/**
 * Longest question text the model is given (about 2,300 tokens): with the instructions and memory
 * notes, more would not fit in its 4,096-token window and the question would fail outright. A longer
 * paste keeps its start and end, with a note of what was left out.
 */
export const MAX_QUESTION_CHARS = 9000;

export function fitQuestion(q: string): string {
  if (q.length <= MAX_QUESTION_CHARS) return q;
  const head = Math.floor(MAX_QUESTION_CHARS * 0.7);
  const tail = MAX_QUESTION_CHARS - head;
  const cut = q.length - head - tail;
  return `${q.slice(0, head)}\n[… ${cut} characters left out: too long to read at once …]\n${q.slice(-tail)}`;
}

/**
 * The model said its window is full: the prompt did not fit beside what is already read in. Every
 * way the LiteRT-LM runtime (0.19/0.20, read from the native library's own strings) says so:
 *  - "Not enough space left in the context window for the input: 3722 + 391 >= 4096" (the used
 *    steps plus the input's tokens against the window: checked by the numbers, so a reworded
 *    message still counts);
 *  - "Prefill input length exceeds available state entries (remaining capacity: 371)";
 *  - "Input token ids are too long. Exceeding the maximum number of tokens allowed: N";
 *  - "Max number of tokens reached, the context window is full." / "Reached maximum number of
 *    tokens." (the answer ran into the end);
 *  - the executor's "(N) exceeds max_num_tokens (M)", "... the KV cache size", "... cache
 *    capacity (M)", "... max sequence length (M)", "... NPU context size (M)", "... maximum
 *    available/supported signature length (M)", read by the numbers too;
 *  - a bare "Task failed with state: 7" (DependentTaskFailed: the prefill before the answer
 *    failed) or 5 (MaxNumTokensReached), seen on the Pixel 5 after ~2900 chat tokens.
 */
const FULL_WORDING = new RegExp(
  [
    'context window',
    'context (?:is )?full',
    'window is full',
    '(?:maximum|max) number of tokens',
    'token ids are too long',
    'exceeds (?:the )?(?:available state entries|kv.?cache|max_num_tokens|max sequence length)',
    'exceeds (?:the )?(?:maximum )?(?:available |supported )?(?:signature length|npu context size)',
    'exceeds cache capacity',
    'remaining capacity',
    'prefill (?:input )?length exceeds',
    'task failed with state: [57]\\b',
  ].join('|'),
  'i',
);

export function isContextFull(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  if (FULL_WORDING.test(m)) return true;
  // By the numbers: "A + B >= N" (used + input against the window) and "(A) exceeds ... (N)".
  const sum = /(\d+)\s*\+\s*(\d+)\s*>=?\s*(\d+)/.exec(m);
  if (sum && +sum[1] + +sum[2] >= +sum[3] && +sum[3] >= 256) return true;
  const over = /\((\d+)\)\s*exceeds\b[^()]{0,60}\((\d+)\)/i.exec(m);
  return !!over && +over[1] > +over[2];
}

/** One question and answer, as shown in the chat (not the memory notes sent with it). */
export type Turn = {
  q: string;
  a: string;
  at: number;
  /** The app's own notes that came with the question ("[app] …" lines, shown.ts), kept with it. */
  notes?: string;
};

export type ChatState = {
  /**
   * Running summary of what came before [turns] and after [earlier]: the recent past, in some
   * detail.
   */
  summary: string;
  /**
   * The long past in a few sentences: what [summary] was before it grew stale (see [compact]).
   * Together they are the middle tier of whole-life context: [turns] word for word, then
   * [summary], then [earlier], and everything else in memory search, which the model reaches
   * through its tools. Absent in a chat saved before this tier existed.
   */
  earlier?: string;
  /** Tokens of turns [summary] has absorbed since it was last folded into [earlier]. */
  absorbed?: number;
  /** Turns not yet in the summary, oldest first. */
  turns: Turn[];
};

/** Words that may close a sign-off: "…, thanks", "… now, bye". */
const TAIL = String.raw`(\s*,?\s*(now|then|thanks?( you)?|cheers|bye|see you|for now|for (today|the day|a bit|a while)))*\s*[.!]*\s*$`;
const END = [
  String.raw`\b(i'?m|i am|we'?re|we are) (going out|heading (out|off)|off( out| to bed)?|leaving|going to bed|done)`,
  String.raw`\b(that'?s|that is) (all|it|everything)`,
  String.raw`\bthanks?( you)?,? that'?s (it|all)`,
  String.raw`\b(talk|speak) (to you )?(later|soon)`,
  String.raw`\b(bye|goodbye|good ?night|night night|see you( later)?|see ya)`,
].map((p) => new RegExp(p + TAIL, 'i'));

/** "I'm going out", "that's all", "bye", "goodnight": the conversation has come to a natural end. */
export function isNaturalEnd(text: string): boolean {
  const t = text.trim();
  return END.some((r) => r.test(t));
}

export type CompactReason = 'size' | 'idle' | 'end';

/**
 * What a fresh model chat starts with: its system prompt and the last turns as real messages.
 * The turns used to be written into the system prompt ("The user asked: … You answered: …"),
 * and the model took them as a pattern: asked for the same story about someone else it gave the
 * last story again with the name changed, and asked "What is it about?" after a poem it said it
 * had no context (bench/llm/context.ts, docs/BENCH.md "Chat context"). As turns of the chat
 * itself they read as what they are, exactly as in a chat that was never restarted.
 */
export type ChatStart = { system: string; turns: ChatTurn[] };

/** The model's system prompt for a fresh chat: the usual one plus the summary of what came before. */
export function chatSystem(base: string, state: ChatState): string {
  if (!state.summary && !state.earlier) return base;
  const long = state.earlier ? `\nLong ago (summary): ${state.earlier}` : '';
  const recent = state.summary ? `\nEarlier in it (summary): ${state.summary}` : '';
  return `${base}\n\nThis is one continuing conversation with the user.${long}${recent}`;
}

/**
 * The newest turns a fresh chat holds word for word ([verbatimCount]), as the user and model
 * messages they were, oldest first. A turn with no question or no answer text is left out (the
 * chat's sides must alternate). The user's side is written as every question reaches the model
 * ([questionPart]: the time it was asked, then "Question: …"), so the turns handed back and the
 * next question look alike, as they do in a kept chat. With the earlier ones bare, the model
 * read the next question's date line as the thing asked about ("What is it about?" after a poem:
 * "I do not have any information about what is happening on Sunday, November 29…").
 */
export function chatTurns(
  state: ChatState,
  keepTokens = verbatimTokens(DEFAULT_BUDGET_TOKENS),
): ChatTurn[] {
  const n = verbatimCount(state.turns, keepTokens);
  const out: ChatTurn[] = [];
  for (const t of n ? state.turns.slice(-n) : []) {
    if (!t.q.trim() || !t.a.trim()) continue;
    out.push(
      { role: 'user', text: `${t.notes ?? ''}${questionPart(t.q, new Date(t.at))}` },
      { role: 'model', text: t.a },
    );
  }
  return out;
}

export function chatStart(
  base: string,
  state: ChatState,
  keepTokens = verbatimTokens(DEFAULT_BUDGET_TOKENS),
): ChatStart {
  return { system: chatSystem(base, state), turns: chatTurns(state, keepTokens) };
}

/**
 * The most a chat's earlier turns are read in by one background step (about 1.5-2 s on a Pixel 5,
 * at least one whole exchange): a request waits for at most the step under way, never for the
 * whole history (phone, 21 Dec: "base read chars=2648 turns=24 ms=17821" stood before the first
 * request after a start, and its card came at about 29 s).
 */
export const CHAT_READ_STEP_TOKENS = 120;

/**
 * Where each background step of reading a chat's start in ends, as counts of [turns] (whole
 * exchanges), from [from] turns already read: 0 first (the system prompt alone, loaded from its
 * saved state) when nothing is read yet, then about [stepTokens] of turns a step, the last step
 * ending at all of them. Empty when everything is read already.
 */
export function chatReadEnds(
  turns: ChatTurn[],
  from = 0,
  stepTokens = CHAT_READ_STEP_TOKENS,
): number[] {
  const ends: number[] = from <= 0 ? [0] : [];
  let at = Math.max(0, from - (from % 2));
  let size = 0;
  for (let i = at; i + 1 < turns.length; i += 2) {
    const pair = tokensOf(turns[i].text.length + turns[i + 1].text.length);
    if (i > at && size + pair > stepTokens) {
      ends.push(i);
      at = i;
      size = 0;
    }
    size += pair;
  }
  const last = turns.length - (turns.length % 2);
  if (last > Math.max(0, from) && ends.at(-1) !== last) ends.push(last);
  return ends;
}

/** Characters a fresh chat starts with (its system prompt and its turns), for [Conversation.started]. */
export const startChars = (s: ChatStart) =>
  s.system.length + s.turns.reduce((n, t) => n + t.text.length, 0);

export const SUMMARY_SYSTEM =
  'You keep a running summary of a conversation between a user and their assistant. Write plain ' +
  'sentences, at most 120 words. Keep names, numbers, places, decisions, plans and open questions; ' +
  'drop small talk. Never invent anything. Reply with the summary only.';

export const SUMMARY_MAX_TOKENS = 200;

/**
 * Once the recent summary has absorbed this many tokens of turns it is folded into the long-past
 * summary and starts again. One summary rewritten at every compaction loses the oldest things
 * first and unevenly (a summary of a summary of a summary); two tiers, each written from fresh
 * text, keep the long past short and the recent past detailed. About two windows of talk.
 */
export const FOLD_AFTER_TOKENS = WINDOW_TOKENS * 2;
export const EARLIER_MAX_TOKENS = 240;

/**
 * Most tokens the summaries add to the chat's start (long past, recent, and their labels): the
 * budget the window leaves is spent on them last, after the system prompt, the word-for-word turns
 * and the answer's room (see the budget test in conversation-test).
 */
export const SUMMARIES_MAX_TOKENS = EARLIER_MAX_TOKENS + SUMMARY_MAX_TOKENS + 40;

export const FOLD_SYSTEM =
  'You keep the long-term summary of a conversation between a user and their assistant, going ' +
  'back months or years. Write plain sentences, at most 150 words. Keep what stays true or ' +
  'matters later: who the people are, places, standing plans, preferences, decisions, ongoing ' +
  'projects, dated events. Drop what was only of the moment. Never invent anything. Reply with the ' +
  'summary only.';

export function foldPrompt(earlier: string, recent: string): string {
  return `${earlier ? `Long-term summary so far: ${earlier}\n\n` : ''}Newer summary to fold in: ${recent}\n\nUpdated long-term summary:`;
}
export function summaryPrompt(previous: string, turns: Turn[]): string {
  const all = turns.map((t) => `User: ${t.q}\nAssistant: ${t.a}`);
  // Newest first until the cap: a long backlog must not overflow the summary pass itself.
  const kept: string[] = [];
  let size = 0;
  for (let i = all.length - 1; i >= 0; i--) {
    if (kept.length && size + all[i].length > SUMMARY_INPUT_CHARS) break;
    kept.unshift(all[i].slice(-SUMMARY_INPUT_CHARS));
    size += all[i].length;
  }
  const lines = kept.join('\n');
  return `${previous ? `Summary so far: ${previous}\n\n` : ''}New part of the conversation:\n${lines}\n\nUpdated summary:`;
}

/** Cleans the model's summary; null if it is empty or unusable. */
export function parseSummary(reply: string): string | null {
  const s = reply
    .replace(/^\s*(updated )?summary\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length >= 8 ? s.slice(0, 1200) : null;
}

/**
 * The chat as the model holds it. [fresh] = the next question starts a new model chat (first
 * question, after a restart or a compaction); otherwise it continues the one the model has.
 */
export class Conversation {
  state: ChatState;
  private fresh = true;
  /** Rough tokens in the model's current chat (system prompt + every prompt and answer). */
  private used = 0;
  private lastAt = -Infinity;
  private lastSpokeAt = -Infinity;
  /** Turns waiting to be summarised are being summarised now (a second pass waits). */
  compacting = false;

  constructor(
    state?: ChatState,
    public budgetTokens = DEFAULT_BUDGET_TOKENS,
  ) {
    this.state = state ?? { summary: '', turns: [] };
    const last = this.state.turns.at(-1);
    if (last) this.lastAt = last.at;
  }

  /**
   * Whether the next question continues the model's chat (false: start one with [chatStart]).
   * The arguments are ignored: the chat is always continuous now (kept for older callers).
   */
  keepHistory(_heard?: boolean, _now?: number): boolean {
    return !this.fresh;
  }

  /** A fresh model chat started with this many characters ([startChars]: system prompt and turns). */
  started(chars: number) {
    this.fresh = false;
    this.used = tokensOf(chars);
  }

  /** A question was answered: [promptChars] is everything sent for it (notes included). */
  record(
    q: string,
    a: string,
    promptChars: number,
    now: number,
    notes?: string,
    /** The model's own count of its chat after this answer (LiteRT-LM), when it gave one. */
    contextTokens?: number,
  ) {
    this.state.turns.push(notes ? { q, a, at: now, notes } : { q, a, at: now });
    // The runtime's count replaces the estimate: four characters a token drifts by a fifth either
    // way (numbers, other languages, photos), and a chat past its window fails the next question.
    if (contextTokens !== undefined && contextTokens > 0) this.used = contextTokens;
    else this.used += tokensOf(promptChars + a.length);
    this.lastAt = now;
    this.lastSpokeAt = now;
  }

  /**
   * Edit / Try again: the last exchange is taken back. Its turn goes (when it is the one with
   * this answer) and the model's chat starts fresh from the summary and the turns left, so the
   * model never sees the old answer again. True if a turn was removed.
   */
  dropLast(answer: string): boolean {
    const last = this.state.turns.at(-1);
    const match = !!last && last.a.trim() === answer.trim();
    if (match) {
      this.state.turns.pop();
      this.lastAt = this.state.turns.at(-1)?.at ?? -Infinity;
    }
    this.restart();
    return match;
  }

  /**
   * Delete any exchange the owner removed. Its turn goes when it is among the held turns
   * ('turn'). Otherwise it was folded into the running summary, which may still say something from
   * it, so the summary is cleared ('summary': the caller rebuilds it from what is left) or there
   * is nothing of it here ('none'). The model's chat starts fresh from what remains, so it never
   * sees the deleted words again.
   */
  forget(q: string, a: string): 'turn' | 'summary' | 'none' {
    const turns = this.state.turns;
    const i = turns.findLastIndex((t) => t.a.trim() === a.trim() && t.q.trim() === q.trim());
    let out: 'turn' | 'summary' | 'none' = 'none';
    if (i >= 0) {
      turns.splice(i, 1);
      out = 'turn';
    } else if (this.state.summary) {
      this.state.summary = '';
      out = 'summary';
    }
    this.lastAt = turns.at(-1)?.at ?? -Infinity;
    this.restart();
    return out;
  }

  /** The summary rebuilt after [forget] cleared it ([summary] null: nothing usable, stays empty). */
  rebuilt(summary: string | null) {
    if (summary) this.state.summary = summary;
    this.restart();
  }

  /**
   * Answer versions (Try again keeps the earlier answers): the one now shown becomes the turn's
   * answer. [from]: the answer stored now (undefined: none, a failed attempt); [to]: the one to
   * store (undefined: none). The turn is found by its answer, newest first; a turn
   * gained goes in order of [at]. The model's chat starts fresh from the summary and the turns,
   * so it sees only the version on screen. True if a turn changed.
   */
  swapAnswer(q: string, from: string | undefined, to: string | undefined, at: number): boolean {
    const turns = this.state.turns;
    let changed = false;
    if (from !== undefined) {
      const i = turns.findLastIndex((t) => t.a.trim() === from.trim());
      if (i >= 0) {
        if (to === undefined) turns.splice(i, 1);
        else turns[i] = { ...turns[i], a: to };
        changed = true;
      }
    } else if (to !== undefined) {
      const i = turns.findLastIndex((t) => t.at <= at);
      turns.splice(i + 1, 0, { q, a: to, at });
      changed = true;
    }
    if (changed) {
      this.lastAt = turns.at(-1)?.at ?? -Infinity;
      this.restart();
    }
    return changed;
  }

  /** Sidekick finished speaking (Voice idle): the spoken follow-up window starts again. */
  answered(now: number) {
    this.lastSpokeAt = now;
  }

  /** Said over or right after an answer. */
  isFollowUp(heard: boolean, now: number): boolean {
    return heard || now - this.lastSpokeAt <= FOLLOW_UP_MS;
  }

  usedTokens(): number {
    return this.used;
  }

  /**
   * A question of [promptChars] wouldn't fit in the model's chat: start a fresh one (from the
   * summary and the last turns) instead of continuing. True if it restarted.
   */
  fitOrRestart(promptChars: number): boolean {
    if (this.fresh) return false;
    if (this.used + tokensOf(promptChars) + ANSWER_RESERVE_TOKENS <= HARD_LIMIT_TOKENS)
      return false;
    this.restart();
    return true;
  }

  /** Why the older turns should be summarised now, if they should. [lastQuestion]: just answered. */
  compactReason(now: number, lastQuestion?: string): CompactReason | null {
    if (this.compacting) return null;
    if (lastQuestion && isNaturalEnd(lastQuestion)) return this.state.turns.length ? 'end' : null;
    if (!this.fresh && this.used > this.budgetTokens) return 'size';
    if (this.idleFor(now) >= IDLE_COMPACT_MS && this.older().length) return 'idle';
    return null;
  }

  /** Time since the last answered question. */
  idleFor(now: number): number {
    return now - this.lastAt;
  }

  /** The model's chat was lost (model unloaded): the next question starts a fresh one. */
  restart() {
    this.fresh = true;
    this.used = 0;
  }

  /** Tokens of turns a fresh chat holds word for word (chatTurns). */
  keepTokens(): number {
    return verbatimTokens(this.budgetTokens);
  }

  /** The newest turns, which the model's chat holds word for word, kept or fresh. */
  held(): Turn[] {
    const turns = this.state.turns;
    const n = verbatimCount(turns, this.keepTokens());
    return n ? turns.slice(-n) : [];
  }

  /** Turns to summarise: all but the newest ones a fresh chat holds word for word. */
  older(): Turn[] {
    const turns = this.state.turns;
    return turns.slice(0, turns.length - verbatimCount(turns, this.keepTokens()));
  }

  /**
   * The first [count] turns are now in [summary] (null: nothing could be summarised); the model's
   * chat restarts from the summary and the last turns.
   */
  compacted(summary: string | null, count: number, fold?: { earlier: string }) {
    if (fold) {
      this.state.earlier = fold.earlier;
      this.state.absorbed = 0;
    }
    if (summary !== null) {
      this.state.absorbed =
        (this.state.absorbed ?? 0) +
        this.state.turns
          .slice(0, count)
          .reduce((n, t) => n + tokensOf(t.q.length + t.a.length + (t.notes?.length ?? 0)), 0);
      this.state.summary = summary;
      this.state.turns = this.state.turns.slice(count);
    }
    this.state.turns = this.state.turns.slice(-MAX_SAVED_TURNS);
    this.fresh = true;
    this.used = 0;
  }

  /** Forget everything: Delete all data, or New chat (memories stay; only this chat starts over). */
  reset() {
    this.state = { summary: '', turns: [] };
    this.fresh = true;
    this.used = 0;
    this.lastAt = -Infinity;
    this.lastSpokeAt = -Infinity;
  }
}

export type CompactDeps = {
  /** Runs the summary prompt as a background model pass (yields to questions). */
  summarise: (prompt: string, system?: string) => Promise<string>;
  /** Counts background passes stopped by a question: a stopped summary is cut short. */
  preemptions: () => number;
  save: (s: ChatState) => void;
  /** Reads the new chat's start (system prompt and turns) in ahead of the next question. */
  prepare?: (start: ChatStart) => void;
};

/**
 * Summarises the older turns into the running summary and restarts the model's chat from it.
 * False when nothing changed (a question interrupted it, or the model gave nothing usable): the
 * next trigger tries again.
 */
export async function compact(
  conv: Conversation,
  deps: CompactDeps,
  base: string,
): Promise<boolean> {
  if (conv.compacting) return false;
  conv.compacting = true;
  try {
    const older = conv.older();
    let summary: string | null = null;
    let fold: { earlier: string } | undefined;
    let prior = conv.state.summary;
    if (older.length) {
      const before = deps.preemptions();
      // The recent summary has taken in a lot since it began: its content moves into the long-past
      // summary (written from the pair, not from a rewrite of a rewrite) and it starts again from
      // the turns being summarised now.
      if (prior && (conv.state.absorbed ?? 0) >= FOLD_AFTER_TOKENS) {
        const folded = parseSummary(
          await deps.summarise(foldPrompt(conv.state.earlier ?? '', prior), FOLD_SYSTEM),
        );
        if (deps.preemptions() !== before || !folded) return false;
        fold = { earlier: folded };
        prior = '';
      }
      const reply = await deps.summarise(summaryPrompt(prior, older));
      if (deps.preemptions() !== before) return false;
      summary = parseSummary(reply);
      if (!summary) return false;
    }
    conv.compacted(summary, older.length, fold);
    deps.save(conv.state);
    deps.prepare?.(chatStart(base, conv.state, conv.keepTokens()));
    return true;
  } catch (e) {
    console.log(`[chat] compaction failed: ${errorLabel(e)}`);
    return false;
  } finally {
    conv.compacting = false;
  }
}
