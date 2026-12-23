/**
 * The held-back set of the closed-card bench, written before the fix and scored once, on the final
 * code. Never read while building; none of these wordings is in a prompt or a test.
 */
import type { ClosedCase } from './closedcard';

export const CLOSED_HELD: ClosedCase[] = [
  ['change', 'event', 'en', 'actually, quarter to six would suit better'],
  ['change', 'event', 'de', 'Lieber eine Stunde später, um fünf'],
  ['change', 'event', 'es', 'mejor el jueves'],
  ['change', 'event', 'fr', 'plutôt à 11 heures'],
  ['change', 'event', 'it', 'facciamo alle sette e un quarto'],
  ['change', 'event', 'pt', 'muda para as 18h'],
  ['change', 'event', 'nl', 'doe toch maar half acht'],
  ['change', 'event', 'pl', 'niech będzie o dziewiątej'],
  ['change', 'event', 'ja', 'やっぱり3時半にして'],
  ['change', 'event', 'en', 'call it Budget catch-up instead'],
  ['change', 'message', 'en', 'say twenty minutes, not ten'],
  ['change', 'message', 'de', 'Schick es doch an Jonas'],
  ['change', 'reminder', 'en', 'half an hour earlier, please'],
  ['change', 'reminder', 'es', 'que sea a las ocho y media'],
  ['other', 'event', 'en', 'How tall is the Eiffel Tower?'],
  ['other', 'event', 'en', 'Set a timer for half an hour'],
  ['other', 'event', 'de', 'Wie spät ist es in Tokio?'],
  ['other', 'event', 'es', '¿Qué tiempo hará el jueves?'],
  ['other', 'event', 'fr', 'Appelle Camille'],
  ['other', 'message', 'en', "What's on my calendar at half past four?"],
  ['other', 'message', 'it', 'Accendi la torcia'],
  ['other', 'reminder', 'pl', 'Kto wygrał mecz wczoraj?'],
  ['other', 'reminder', 'ja', '7時に起こして'],
  ['other', 'reminder', 'en', 'Look up trains to York at half past four'],
];
