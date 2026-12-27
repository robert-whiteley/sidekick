/**
 * The one place an error becomes words for the owner. Everything the app shows after something
 * fails (a bubble, a card, a dialog, a note, the screen's error fallback) goes through
 * [friendlyError]: a short plain sentence and whether trying again can help. Codes, messages,
 * stacks, file names and SQL never reach the screen; the technical cause goes only to the phone's
 * own log (errorLabel in log.ts, on-device, nothing is sent anywhere).
 * __tests__/friendly-error-test.ts checks the mapper; __tests__/no-raw-errors-test.ts fails when
 * UI code prints an error's own text.
 */
import { t, tx } from '@/i18n';

export type FriendlyKind =
  'answer' | 'storage' | 'data' | 'network' | 'file' | 'permission' | 'stopped' | 'other';

export type Friendly = {
  kind: FriendlyKind;
  /** Plain words for the screen: one short sentence, no codes, paths or jargon. */
  message: string;
  /** Whether "Try again" may help (offered next to the message). */
  retry: boolean;
};

const TEXT: Record<FriendlyKind, string> = {
  answer: tx('Something went wrong answering that. Try again.'),
  storage: tx("There isn't enough room on this phone. Free some space, then try again."),
  data: tx("Sidekick couldn't read or save that just now. Try again."),
  network: tx("Couldn't connect. Check your internet and try again."),
  file: tx(
    'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.',
  ),
  permission: tx('Sidekick needs your permission for that. You can allow it in Settings.'),
  stopped: tx('Stopped.'),
  other: tx('Something went wrong. Try again.'),
};

/** What the owner sees when an answer fails (chat bubble, spoken line): the English key, shown through t(). */
export const ANSWER_FAILED_TEXT = TEXT.answer;

function parts(e: unknown): { code: string; name: string; text: string } {
  if (e instanceof Error) {
    const code = (e as { code?: unknown }).code;
    return { code: typeof code === 'string' ? code : '', name: e.name, text: e.message };
  }
  if (e && typeof e === 'object') {
    const o = e as { code?: unknown; message?: unknown };
    return {
      code: typeof o.code === 'string' ? o.code : '',
      name: '',
      text: typeof o.message === 'string' ? o.message : '',
    };
  }
  return { code: '', name: '', text: typeof e === 'string' ? e : '' };
}

/** Whether [e] is the phone's language model failing (a native ERR_LLM). */
export function isLlmError(e: unknown): boolean {
  const { code, text } = parts(e);
  return code === 'ERR_LLM' || /status code: \d+|tensor_buffer|executor\.cc/i.test(text);
}

/** Maps any error to words for the owner. Never throws; unknown things get the generic line. */
export function friendlyError(e: unknown): Friendly {
  const { code, name, text } = parts(e);
  const all = `${code} ${name} ${text}`;
  let kind: FriendlyKind;
  if (name === 'WrongFileError') kind = 'file';
  else if (/cancel|abort|stopp?ed/i.test(all) && !/sqlite|no such/i.test(all)) kind = 'stopped';
  else if (isLlmError(e)) kind = 'answer';
  else if (/ENOSPC|no space|storage ?full|disk full|not enough (space|storage)/i.test(all))
    kind = 'storage';
  else if (/permission|not allowed|denied|unauthori[sz]ed/i.test(all)) kind = 'permission';
  else if (/network|offline|timed? ?out|ENOTFOUND|unreachable|connection|fetch failed/i.test(all))
    kind = 'network';
  else if (
    /sqlite|SQL|database|no such (column|table)|constraint|syntax error|variable|statement|not a database|ERR_DB|ERR_SQL/i.test(
      all,
    )
  )
    kind = 'data';
  else kind = 'other';
  return { kind, message: t(TEXT[kind]), retry: kind !== 'stopped' && kind !== 'permission' };
}

/** Shorthand: the words for [e]. */
export const friendlyMessage = (e: unknown): string => friendlyError(e).message;

/** The words for a failed answer: any unclassified failure there is "went wrong answering". */
export function answerFailure(e: unknown): string {
  const f = friendlyError(e);
  return f.kind === 'other' ? t(TEXT.answer) : f.message;
}
