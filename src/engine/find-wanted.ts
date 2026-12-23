/**
 * What a request to find something is after, asked only while the search it needs is off
 * (phone-search.ts): the phone's file picker opens for a file and for nothing else. The kind the
 * tool was filled with is not enough: "Find my photos of …" and "Where did I put my sunglasses?"
 * were filled as "any" and opened the picker at Downloads (emulator, 23 Dec). One letter, in any
 * language; an unclear one opens nothing. Tested in __tests__/find-wanted-test.ts.
 */
export type Wanted = 'file' | 'photo' | 'other';

export const WANTED_TOKENS = 2;

// Made-up requests; none is a bench case or from a phone run.
export const WANTED_SYSTEM =
  'You do not answer messages. You only say, with one letter, what a message wants found. The message may be in any language.\n' +
  'A: a file on the phone: a document, PDF, invoice, spreadsheet, download, ticket or letter\n' +
  'B: photos, pictures, screenshots or videos\n' +
  'C: anything else: a thing in the world, a place, a person, a fact, or unclear\n\n' +
  [
    ['Open the insurance PDF', 'A'],
    ['Pictures from the wedding', 'B'],
    ['Where have I left my scarf?', 'C'],
    ['Such die Stromrechnung vom März', 'A'],
    ['Zeig mir Bilder vom Garten', 'B'],
    ['¿Dónde está el mando de la tele?', 'C'],
    ['Retrouve mon CV', 'A'],
    ['La foto del gatto sul divano', 'B'],
    ['Who has my spare key?', 'C'],
    ['スクリーンショットを探して', 'B'],
  ]
    .map(([q, x]) => `Message: "${q}"\nLetter: ${x}`)
    .join('\n\n');

export const wantedPrompt = (question: string) =>
  `Message: "${question.length > 300 ? `${question.slice(0, 300)}…` : question}"\nLetter:`;

const KINDS: Record<string, Wanted> = { A: 'file', B: 'photo', C: 'other' };
export const parseWanted = (reply: string): Wanted =>
  KINDS[/^[\W_]*([ABC])\b/.exec(reply.trim())?.[1] ?? ''] ?? 'other';

/**
 * What to do about a search for [wanted] with [on] allowed: search, open the file picker, or say
 * which part of phone search is off.
 */
export function searchGate(
  wanted: Wanted,
  on: { photos: boolean; files: boolean },
): 'search' | 'pick' | 'photos off' | 'off' {
  if (wanted === 'photo') return on.photos ? 'search' : 'photos off';
  // A letter or an invoice can be a photo of it, so photos alone are searched for a file too.
  if (on.photos || on.files) return 'search';
  return wanted === 'file' ? 'pick' : 'off';
}
