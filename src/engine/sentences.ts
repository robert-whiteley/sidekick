/**
 * Splits streamed text into whole sentences so speech can start before the answer finishes.
 * Returns the sentences that are complete and the unfinished remainder.
 */
export function takeSentences(buffer: string): { done: string[]; rest: string } {
  const done: string[] = [];
  // A sentence ends at . ! ? (also Arabic ؟ and the danda ।) or a newline (plus closing
  // quotes/brackets) followed by whitespace, so "3.5" or "e.g.x" never split mid-number.
  // Chinese and Japanese write no space after 。！？, so there the next character is enough, as
  // long as it isn't another mark or a closing quote that belongs to the sentence.
  // The final sentence waits until more text arrives.
  const end =
    /\n|[.!?\u061F\u0964]+["')\]\u201D\u2019]*(?=\s)|[\u3002\uFF01\uFF1F\uFF0E]+[\u300D\u300F\uFF09\u3011"')\]\u201D\u2019]*(?=[^\u3002\uFF01\uFF1F\uFF0E\u300D\u300F\uFF09\u3011"')\]\u201D\u2019])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = end.exec(buffer))) {
    const stop = m.index + m[0].length;
    const s = buffer.slice(last, stop).trim();
    if (s) done.push(s);
    last = stop;
  }
  return { done, rest: buffer.slice(last) };
}

/**
 * Removes markdown a speech engine would read out loud: emphasis and code marks, headings, list
 * bullets, links, and table pipes (a row is read as "a, b"; the |---| line is dropped).
 */
export function forSpeech(text: string): string {
  return (
    text
      // A line across (---, ***, ___) and a heading's underline (===) are not read out.
      .replace(/^\s{0,3}(?:([-*_])(?:\s*\1){2,}|={2,})\s*$/gm, '')
      .replace(/^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-*:?\s*$/gm, '')
      .replace(/^\s*\|(.*?)\|?\s*$/gm, (_, row: string) =>
        row
          .split('|')
          .map((c) => c.trim())
          .filter(Boolean)
          .join(', '),
      )
      .replace(/^\s*[-*+\u2022]\s+/gm, '')
      .replace(/[*_`#>]+/g, '')
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * The first words to speak when an answer's first sentence is long: the model writes a few
 * words a second on an older phone, so waiting for the full stop of a 25-word sentence held the
 * voice back for seconds after the answer had begun (wake word to voice 7–12 s, Pixel 5, vc13).
 * Once [FIRST_PART_MIN_CHARS] are written with no sentence end, the text up to its last clause
 * mark (, ; : or a dash, then a space) goes first, if that part is at least
 * [FIRST_PART_MIN_PART] long; the rest follows sentence by sentence. With no clause mark in
 * [FIRST_PART_WORDS_CHARS], the whole words so far go: about 7 tokens a second are written, near
 * 28 characters, and about 15 are said, so the rest is there before the voice needs it. Null:
 * keep waiting.
 */
export const FIRST_PART_MIN_CHARS = 26;
export const FIRST_PART_MIN_PART = 18;
export const FIRST_PART_WORDS_CHARS = 60;

export function takeFirstPart(buffer: string): { part: string; rest: string } | null {
  if (buffer.length < FIRST_PART_MIN_CHARS || takeSentences(buffer).done.length) return null;
  const mark = /(?:[,;:]|\s[–—-])(?=\s)/g;
  let cut = -1;
  let m: RegExpExecArray | null;
  while ((m = mark.exec(buffer))) cut = m.index + m[0].length;
  if (cut < FIRST_PART_MIN_PART) {
    if (buffer.length < FIRST_PART_WORDS_CHARS) return null;
    cut = buffer.search(/\s\S*$/);
    if (cut < FIRST_PART_MIN_PART) return null;
  }
  const part = buffer.slice(0, cut).trim();
  // Not inside a link: its address would be read out.
  if (part.lastIndexOf('[') > part.lastIndexOf(')')) return null;
  // A list or a table is left whole: its lines end the parts.
  if (/\n|\|/.test(part)) return null;
  return { part, rest: buffer.slice(cut) };
}
