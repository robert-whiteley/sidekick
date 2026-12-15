/**
 * A person or app filter written by the model ("from") is a short name, never a sentence. The
 * model sometimes copies the request itself into the slot; used as a filter it matches nothing
 * and the reply then repeats the request as if it were a name. Checked by shape, in any language:
 * no sentence punctuation, a few words at most, and not a copy of the request's own words.
 */

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** At most this many words make a name ("Mary Jane Watson", "Mum and Dad's"). */
const MAX_NAME_WORDS = 4;
const MAX_NAME_CHARS = 40;

/** True when [value] can be a person's or app's name: short, no sentence punctuation. */
export function looksLikeName(value: string | null | undefined): boolean {
  const v = (value ?? '').trim();
  if (!v || v.length > MAX_NAME_CHARS) return false;
  if (/[?!¿¡？！。…;:]|\.\s*\S/.test(v)) return false;
  const n = words(v).length;
  return n > 0 && n <= MAX_NAME_WORDS;
}

/**
 * [value] when it is usable as a name for [question], else null (no filter). A value made of
 * (most of) the request's own words is the request echoed back, not a name.
 */
export function nameFromModel(value: string | null | undefined, question: string): string | null {
  const v = (value ?? '').trim();
  if (!looksLikeName(v)) return null;
  const vw = words(v);
  const qw = words(question);
  if (vw.length >= 2 && qw.length >= 3) {
    const inQuestion = new Set(qw);
    const echoed = vw.filter((w) => inQuestion.has(w)).length;
    if (echoed === vw.length && vw.length / qw.length >= 0.5) return null;
  }
  return v;
}
