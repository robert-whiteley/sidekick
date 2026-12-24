/**
 * Reads a screen's text aloud with Pause, Back, Skip and Stop (read-aloud-logic.ts has the rules).
 * The voice is told the text from a chunk to the end; Pause, Back and Skip stop it and start again
 * at a chunk, because the voice does not say where it is: the position is worked out from the time
 * spoken. Tests: __tests__/read-aloud-test.ts.
 */
import {
  chunkMs,
  indexAfter,
  type ReadAction,
  readStep,
  type ReadState,
  startReading,
  textFrom,
} from './read-aloud-logic';

/** What it needs of a voice: the text, said now, and a way to cut it off. */
export type Voice = { finish(text: string): void; stop(): void };

export class ReadAloud {
  private s: ReadState;
  private voice: Voice | null = null;
  private base = 0;
  private startedAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** When it was last paused: a pause left for long is no longer meant by a bare "carry on". */
  pausedAt = 0;
  private readonly listeners = new Set<(s: ReadState) => void>();

  constructor(
    text: string,
    private readonly makeVoice: () => Voice,
    private readonly rate: () => number = () => 1,
    private readonly now: () => number = Date.now,
  ) {
    this.s = startReading(text);
  }

  get state(): ReadState {
    return this.s;
  }

  subscribe(l: (s: ReadState) => void): () => void {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }

  start() {
    if (this.s.status === 'playing') this.play(0);
    else this.emit();
  }

  /** The chunk being spoken now (while playing), else where it stands. */
  private at(): number {
    return this.s.status === 'playing'
      ? indexAfter(this.s.chunks, this.base, this.now() - this.startedAt, this.rate())
      : this.s.index;
  }

  private cut() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.voice?.stop();
    this.voice = null;
  }

  private play(i: number) {
    this.cut();
    this.s = { ...this.s, index: i, status: 'playing' };
    this.base = i;
    this.startedAt = this.now();
    this.voice = this.makeVoice();
    this.voice.finish(textFrom(this.s));
    const left = this.s.chunks.slice(i).reduce((n, c) => n + chunkMs(c, this.rate()), 0);
    this.timer = setTimeout(() => this.apply('finished'), left + 800);
    this.emit();
  }

  private apply(a: ReadAction) {
    const next = readStep(this.s, a, this.at());
    if (
      next.status === 'playing' &&
      (a === 'next' || a === 'back' || a === 'again' || a === 'resume')
    )
      return this.play(next.index);
    if (next.status !== 'playing') this.cut();
    if (next.status === 'paused' && this.s.status !== 'paused') this.pausedAt = this.now();
    this.s = next;
    this.emit();
  }

  pause = () => this.apply('pause');
  resume = () => this.apply('resume');
  next = () => this.apply('next');
  back = () => this.apply('back');
  again = () => this.apply('again');
  stop = () => this.apply('stop');

  private emit() {
    for (const l of this.listeners) l(this.s);
  }
}
