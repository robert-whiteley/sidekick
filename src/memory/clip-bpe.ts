/**
 * The CLIP text tokenizer (byte-level BPE, 49,408 tokens) for the fast frame embedder's questions.
 * Same rules as OpenAI CLIP's `SimpleTokenizer` (MIT): lower-case, collapse spaces, split into
 * words and punctuation, merge byte pairs by the merge list's order. The merge list is the file
 * `clip-bpe-merges.txt` (OpenAI's `bpe_simple_vocab_16e6.txt`, unpacked), downloaded with the model.
 */

export const CLIP_CONTEXT = 77;
const START = 49406;
const END = 49407;
const MERGES_USED = 49152 - 256 - 2;

/** Printable stand-ins for the 256 bytes, as in GPT-2 / CLIP. */
function byteToUnicode(): Map<number, string> {
  const bs: number[] = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = [...bs];
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n);
      n++;
    }
  }
  return new Map(bs.map((b, i) => [b, String.fromCodePoint(cs[i])]));
}

const WORDS =
  /<start_of_text>|<end_of_text>|'s|'t|'re|'ve|'m|'ll|'d|[\p{L}]+|[\p{N}]|[^\s\p{L}\p{N}]+/gu;

export class ClipTokenizer {
  private readonly encoder = new Map<string, number>();
  private readonly ranks = new Map<string, number>();
  private readonly bytes = byteToUnicode();
  private readonly cache = new Map<string, string[]>();

  /** [mergesText]: the whole merge file (first line is a version header). */
  constructor(mergesText: string) {
    const merges = mergesText.split('\n').slice(1, MERGES_USED + 1);
    const chars = [...this.bytes.values()];
    const vocab = [
      ...chars,
      ...chars.map((c) => c + '</w>'),
      ...merges.map((m) => m.replace(' ', '')),
      '<start_of_text>',
      '<end_of_text>',
    ];
    vocab.forEach((t, i) => this.encoder.set(t, i));
    merges.forEach((m, i) => this.ranks.set(m, i));
  }

  private bpe(token: string): string[] {
    const hit = this.cache.get(token);
    if (hit) return hit;
    const chars = [...token];
    let word = [...chars.slice(0, -1), chars[chars.length - 1] + '</w>'];
    while (word.length > 1) {
      let best = Infinity;
      let at = -1;
      for (let i = 0; i < word.length - 1; i++) {
        const r = this.ranks.get(word[i] + ' ' + word[i + 1]);
        if (r !== undefined && r < best) {
          best = r;
          at = i;
        }
      }
      if (at < 0) break;
      word = [...word.slice(0, at), word[at] + word[at + 1], ...word.slice(at + 2)];
    }
    this.cache.set(token, word);
    return word;
  }

  /** Token ids of [text] without the start and end markers. */
  encode(text: string): number[] {
    const clean = text.replace(/\s+/g, ' ').trim().toLowerCase();
    const out: number[] = [];
    for (const m of clean.matchAll(WORDS)) {
      const bytes = new TextEncoder().encode(m[0]);
      const token = [...bytes].map((b) => this.bytes.get(b)!).join('');
      for (const piece of this.bpe(token)) {
        const id = this.encoder.get(piece);
        if (id !== undefined) out.push(id);
      }
    }
    return out;
  }

  /** The model's input: start, the words (cut to fit), end, then zeros up to [CLIP_CONTEXT]. */
  inputIds(text: string): number[] {
    const body = this.encode(text).slice(0, CLIP_CONTEXT - 2);
    const ids = [START, ...body, END];
    return [...ids, ...new Array<number>(CLIP_CONTEXT - ids.length).fill(0)];
  }
}
