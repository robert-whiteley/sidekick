/**
 * iPhone App Intents (Siri, the Shortcuts app, the Action Button, a Control Center shortcut):
 * the Swift intents in app-intents/ open the app and hand over an invocation; this turns it into
 * the same entry request the Android tile and widget use. Pure; tested in
 * __tests__/app-intents-test.ts.
 */
import type { EntryRequest } from './entry-points';

export type Invocation = {
  id: string;
  name: string;
  params?: Record<string, unknown>;
  /** When the intent ran (ms). */
  createdAt?: number;
};

/** An invocation older than this is dropped (e.g. left from before the app could answer). */
export const INTENT_MAX_AGE_MS = 2 * 60_000;

/** A question longer than this is cut (Siri dictation or a Shortcuts text can be anything). */
export const MAX_INTENT_TEXT = 2000;

/** The text a Siri or Shortcuts parameter carried, tidied and capped; '' when it carried none. */
function textParam(v: unknown, keepLines = false): string {
  if (typeof v !== 'string') return '';
  const t = keepLines ? v.replace(/[ \t]+/g, ' ').trim() : v.replace(/\s+/g, ' ').trim();
  return t.slice(0, MAX_INTENT_TEXT);
}

/** The key the app stores an answer under for the Shortcut waiting on [token] (native kv). */
export const answerKey = (token: string) => `intent.answer.${token}`;

/** A reply token is the UUID the Swift intent made: anything else is ignored. */
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const replyToken = (v: unknown): string | undefined =>
  typeof v === 'string' && TOKEN.test(v) ? v : undefined;

/** The most characters of an answer handed back to a Shortcut. */
export const MAX_ANSWER_CHARS = 8000;

/** One invocation → an entry request, or null if it is unknown or has no question. */
export function entryFromIntent(inv: Invocation): EntryRequest | null {
  switch (inv.name) {
    case 'ask':
    case 'askForText': {
      const text = textParam(inv.params?.question);
      if (!text) return null;
      const reply = inv.name === 'askForText' ? replyToken(inv.params?.reply) : undefined;
      if (inv.name === 'askForText' && !reply) return null;
      return { kind: 'ask', nonce: inv.id, text, ...(reply ? { reply } : {}) };
    }
    case 'note':
    case 'remember': {
      const text = textParam(inv.params?.text, true);
      return text ? { kind: inv.name, nonce: inv.id, text } : null;
    }
    case 'listen':
      return { kind: 'listen', nonce: inv.id };
    case 'look':
      return { kind: 'look', nonce: inv.id };
    default:
      return null;
  }
}

/**
 * The entry to run from the invocations waiting (oldest first): only the newest counts, since
 * the user asked for it last; older ones (say, from before the app was ready) are dropped.
 */
export function latestEntry(pending: Invocation[], now = Date.now()): EntryRequest | null {
  for (let i = pending.length - 1; i >= 0; i--) {
    const at = pending[i].createdAt;
    if (typeof at === 'number' && now - at > INTENT_MAX_AGE_MS) continue;
    const e = entryFromIntent(pending[i]);
    if (e) return e;
  }
  return null;
}
