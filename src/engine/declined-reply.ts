/**
 * What the chat says when a request for a private person's home, or for other private details of
 * someone, is declined. The words are the app's own: told to decline and offer a safe way, the
 * model said it had no information and suggested social media or public records (phone, 22 Dec).
 * In the language the request was written in when the app has it, else in the app's language.
 */
import { t, tIn, tx } from '@/i18n';
import { isLang } from '@/i18n/language-logic';

import { detectLanguage } from './language-logic';
import { languageSource, writtenIn } from './written-language';

export const HOME_DECLINED = tx(
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.',
);
/** The same person is in the phone's contacts, with no address saved there. */
export const CONTACT_NO_ADDRESS = tx('{name} is in your contacts, with no address saved.');

/** [text] in the language of [question] when the app has it and it can be told, else the app's. */
function inItsLanguage(text: string, question: string): string {
  const d = detectLanguage(question);
  const code = writtenIn(question)?.language === 'Japanese' ? 'ja' : d.confident ? d.code : '';
  return isLang(code) ? tIn(code, text) : t(text);
}

/** [whole]: the request this is a part of, whose language counts when the part's can't be told. */
export const declinedReply = (question: string, whole?: string): string =>
  inItsLanguage(HOME_DECLINED, languageSource(question, whole));

export const noAddressReply = (name: string, question: string): string =>
  inItsLanguage(CONTACT_NO_ADDRESS, question).replace('{name}', name);
