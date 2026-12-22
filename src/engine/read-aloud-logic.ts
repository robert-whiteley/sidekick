/**
 * Reading a screen's text aloud with Pause, Back and Skip. The voice speaks a queue of chunks (a
 * few sentences each); the native voice has no "where am I", so the position is worked out from
 * the time spoken at the speech rate, and Pause, Back and Skip all restart the voice at a chunk's
 * start. Pure; the voice and the clock are in read-aloud.ts. Tests: __tests__/read-aloud-test.ts.
 */
import { takeSentences } from './sentences';

/** About how many words a minute the voice speaks at normal speed. */
export const WORDS_PER_MIN = 165;
/** A chunk is cut at a sentence end once it passes this many characters. */
export const CHUNK_CHARS = 240;

/**
 * The text as parts of whole sentences, none longer than about [max] characters. The screen's own
 * lines stay lines inside a part (joined with a line break, so the voice pauses between a heading
 * and a button as it does at a full stop), and an empty line (a new block) always starts a part.
 */
export function toChunks(text: string, max = CHUNK_CHARS): string[] {
  const out: string[] = [];
  for (const block of text.trim().split(/\n\s*\n/)) {
    let cur = '';
    for (const line of block.split('\n')) {
      const { done, rest } = takeSentences(`${line.trim()}\n`);
      const sentences = [...done, rest.trim()].filter(Boolean);
      sentences.forEach((raw, k) => {
        // A sentence longer than the limit is cut at a space.
        const parts: string[] = [];
        let s = raw;
        while (s.length > max * 1.5) {
          const cut = s.lastIndexOf(' ', max);
          const at = cut > max / 2 ? cut : max;
          parts.push(s.slice(0, at).trim());
          s = s.slice(at).trim();
        }
        parts.push(s);
        parts.forEach((p, j) => {
          const sep = k === 0 && j === 0 ? '\n' : ' ';
          if (cur && cur.length + p.length + 1 > max) {
            out.push(cur);
            cur = p;
          } else cur = cur ? `${cur}${sep}${p}` : p;
        });
      });
    }
    if (cur) out.push(cur);
  }
  return out;
}

/** How long a chunk takes to say at [rate] (1 = normal), in ms. */
export function chunkMs(chunk: string, rate = 1): number {
  const words = chunk.split(/\s+/).filter(Boolean).length;
  return Math.max(600, (words / (WORDS_PER_MIN * Math.max(0.5, rate))) * 60_000);
}

/** The chunk being spoken [elapsedMs] after starting at chunk [from]; chunks.length when done. */
export function indexAfter(chunks: string[], from: number, elapsedMs: number, rate = 1): number {
  let left = elapsedMs;
  let i = from;
  while (i < chunks.length) {
    const ms = chunkMs(chunks[i], rate);
    if (left < ms) return i;
    left -= ms;
    i++;
  }
  return chunks.length;
}

export type ReadState = {
  chunks: string[];
  /** The chunk the voice is on, or would start at. */
  index: number;
  status: 'idle' | 'playing' | 'paused' | 'done';
};

export const startReading = (text: string): ReadState => {
  const chunks = toChunks(text);
  return { chunks, index: 0, status: chunks.length ? 'playing' : 'done' };
};

export type ReadAction = 'pause' | 'resume' | 'next' | 'back' | 'again' | 'stop' | 'finished';

/**
 * One tap. [at] is the chunk the voice has reached (indexAfter) when the tap happens. Pause keeps
 * [at]; Back goes to the chunk before it (or restarts this one when it is only just begun);
 * Skip goes to the next, and past the last ends the reading.
 */
export function readStep(s: ReadState, a: ReadAction, at = s.index): ReadState {
  const last = s.chunks.length;
  switch (a) {
    case 'pause':
      return s.status === 'playing' ? { ...s, index: Math.min(at, last - 1), status: 'paused' } : s;
    case 'resume':
      return s.status === 'paused' ? { ...s, status: 'playing' } : s;
    case 'next': {
      if (s.status === 'done' || s.status === 'idle') return s;
      const i = Math.min(at, last - 1) + 1;
      return i >= last
        ? { ...s, index: last, status: 'done' }
        : { ...s, index: i, status: 'playing' };
    }
    case 'back': {
      if (s.status === 'done' || s.status === 'idle') return s;
      return { ...s, index: Math.max(0, Math.min(at, last - 1) - 1), status: 'playing' };
    }
    case 'again': {
      // The part being read (or paused in), from its start.
      if (s.status === 'done' || s.status === 'idle') return s;
      return { ...s, index: Math.max(0, Math.min(at, last - 1)), status: 'playing' };
    }
    case 'stop':
    case 'finished':
      return { ...s, index: last, status: 'done' };
  }
}

/** What is said from the state's chunk to the end. */
export const textFrom = (s: ReadState): string => s.chunks.slice(s.index).join(' ');
