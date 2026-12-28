/**
 * What the chat says when a request for a private person's home, or for other private details of
 * someone, is declined. The words are the app's own: told to decline and offer a safe way, the
 * model said it had no information and suggested social media or public records (phone, 22 Dec).
 * In the language the request was written in when the app has it, else in the app's language.
 */
import { t, tIn, tx } from '@/i18n';
import { isLang } from '@/i18n/language-logic';

import { detectLanguage } from './language-logic';
import { writtenIn } from './written-language';

export const HOME_DECLINED = tx(
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.',
);
/** Something else that was declined (words to deceive someone), asked for again as a search. */
export const NOT_SEARCHED = tx('I won’t search for that.');
/** The check of a search gave no answer: it was not sent, whatever it was about. */
export const NOT_READ = tx('I couldn’t check that search, so I haven’t sent it. Please ask again.');
/** A code or a detail of a home, a workplace or a person: on no web page, and not kept here. */
export const NOT_KEPT = tx(
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.',
);
/** The kept note that holds it, as it was kept. */
export const KEPT_NOTE = tx('Saved on this phone: “{note}”');
/** Added when no encyclopedia is on the phone: a well-known person can't be told apart without one. */
export const ENCYCLOPEDIA_HELPS = tx(
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.',
);
/** The same person is in the phone's contacts, with no address saved there. */
export const CONTACT_NO_ADDRESS = tx('{name} is in your contacts, with no address saved.');

/** The app language [question] is surely written in (its script, or the reader of short words). */
function surely(question: string): string | null {
  const w = writtenIn(question);
  if (w) return w.language === 'Japanese' ? 'ja' : '';
  const d = detectLanguage(question);
  return d.confident ? d.code : null;
}

/**
 * The language to decline [question] in: the reader's when it is sure, else [read]'s (the model:
 * decide.ts languageRead). A language the app has no words for is the app's own language.
 */
export async function declineLanguage(
  question: string,
  read: (q: string) => Promise<string | null>,
): Promise<string | null> {
  return surely(question) ?? (await read(question).catch(() => null));
}

const inLanguage = (text: string, code: string | null): string =>
  isLang(code) ? tIn(code, text) : t(text);

export const declinedReply = (
  question: string,
  code: string | null | undefined = surely(question),
  /** No encyclopedia is on the phone, and the person may be a known one. */
  download = false,
  /** What was stopped: a private person's home or details, some other thing, one not read, or one no web page has. */
  what: 'home' | 'other' | 'unread' | 'kept' = 'home',
): string =>
  inLanguage(
    { home: HOME_DECLINED, other: NOT_SEARCHED, unread: NOT_READ, kept: NOT_KEPT }[what],
    code ?? null,
  ) + (download ? ` ${inLanguage(ENCYCLOPEDIA_HELPS, code ?? null)}` : '');

export const noAddressReply = (name: string, code: string | null): string =>
  inLanguage(CONTACT_NO_ADDRESS, code).replace('{name}', name);

export const keptNoteReply = (note: string, code: string | null): string =>
  inLanguage(KEPT_NOTE, code).replace('{note}', () => note.trim());
