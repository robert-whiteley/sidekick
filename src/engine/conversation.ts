/**
 * One continuous conversation (docs/PLAN-v2.md, Chat). The model keeps every turn in its chat; when
 * the chat grows past a budget, after a long idle gap, or at a natural end ("I'm going out"), the
 * older turns are compacted into a running summary and a fresh chat starts whose system prompt
 * holds that summary plus the last turns word for word. Pure logic; tested.
 */

import { withAnswerStyle } from './prompts';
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
  return 4000;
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
export const HARD_LIMIT_TOKENS = 3400;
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
 * The model said its chat is full (or the prompt too long for it). LiteRT-LM 0.19 often reports
 * a full chat only as "Task failed with state: 7" (DependentTaskFailed: the prefill before the
 * answer failed) or state 5 (MaxNumTokensReached), seen on the Pixel 5 after ~2900 chat tokens.
 */
export function isContextFull(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /context window|maximum number of tokens|token ids are too long|task failed with state: [57]\b/i.test(
    m,
  );
}

/** One question and answer, as shown in the chat (not the memory notes sent with it). */
export type Turn = { q: string; a: string; at: number };

export type ChatState = {
  /** Running summary of everything before [turns]. */
  summary: string;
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
 * Said above and below the turns a fresh chat starts with. A list of "User: … You: …" reads as a
 * pattern for the next answer: asked for the same story about someone else, the model gave the
 * last story again with the name and pronouns changed (4 of 18 such requests in a fresh chat,
 * none in a kept one; bench/llm/context.ts). So the lines say what the turns are for, and each
 * turn is told ("The user asked", "You answered") rather than set out as an example.
 */
const RECENT_HEADER =
  'The last exchanges, word for word (for questions about them; a new request gets a new ' +
  'answer, never one of these again with words changed):';
const RECENT_FOOTER = '(That is the conversation so far. Write each new answer from scratch.)';

/** The model's system prompt for a fresh chat: the usual one plus what came before. */
export function chatSystem(
  base: string,
  state: ChatState,
  style?: string,
  keepTokens = verbatimTokens(DEFAULT_BUDGET_TOKENS),
): string {
  const n = verbatimCount(state.turns, keepTokens);
  const recent = n ? state.turns.slice(-n) : [];
  if (!state.summary && !recent.length) return withAnswerStyle(base, style);
  let s = `${base}\n\nThis is one continuing conversation with the user.`;
  if (state.summary) s += `\nEarlier in it (summary): ${state.summary}`;
  if (recent.length) {
    s += `\n${RECENT_HEADER}`;
    for (const t of recent) s += `\nThe user asked: ${t.q}\nYou answered: ${t.a}`;
    s += `\n${RECENT_FOOTER}`;
  }
  // The owner's "How Sidekick answers" goes last: before the exchanges, the model copied its own
  // earlier answers instead (a name was used in 1 of 6 answers, 4 of 6 when last; Gemma 4 E2B).
  return withAnswerStyle(s, style);
}

export const SUMMARY_SYSTEM =
  'You keep a running summary of a conversation between a user and their assistant. Write plain ' +
  'sentences, at most 120 words. Keep names, numbers, places, decisions, plans and open questions; ' +
  'drop small talk. Never invent anything. Reply with the summary only.';

export const SUMMARY_MAX_TOKENS = 200;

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
   * Whether the next question continues the model's chat (false: start one with [chatSystem]).
   * The arguments are ignored: the chat is always continuous now (kept for older callers).
   */
  keepHistory(_heard?: boolean, _now?: number): boolean {
    return !this.fresh;
  }

  /** A fresh model chat started with this system prompt. */
  started(systemChars: number) {
    this.fresh = false;
    this.used = tokensOf(systemChars);
  }

  /** A question was answered: [promptChars] is everything sent for it (notes included). */
  record(q: string, a: string, promptChars: number, now: number) {
    this.state.turns.push({ q, a, at: now });
    this.used += tokensOf(promptChars + a.length);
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

  /** Tokens of turns a fresh chat holds word for word (chatSystem). */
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
  compacted(summary: string | null, count: number) {
    if (summary !== null) {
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
  summarise: (prompt: string) => Promise<string>;
  /** Counts background passes stopped by a question: a stopped summary is cut short. */
  preemptions: () => number;
  save: (s: ChatState) => void;
  /** Reads the new chat's system prompt in ahead of the next question. */
  prepare?: (system: string) => void;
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
  style?: string,
): Promise<boolean> {
  if (conv.compacting) return false;
  conv.compacting = true;
  try {
    const older = conv.older();
    let summary: string | null = null;
    if (older.length) {
      const before = deps.preemptions();
      const reply = await deps.summarise(summaryPrompt(conv.state.summary, older));
      if (deps.preemptions() !== before) return false;
      summary = parseSummary(reply);
      if (!summary) return false;
    }
    conv.compacted(summary, older.length);
    deps.save(conv.state);
    deps.prepare?.(chatSystem(base, conv.state, style, conv.keepTokens()));
    return true;
  } catch (e) {
    console.log(`[chat] compaction failed: ${errorLabel(e)}`);
    return false;
  } finally {
    conv.compacting = false;
  }
}
