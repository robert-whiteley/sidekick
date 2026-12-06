import type { ReadingVideo } from '@/features/ask/live-status-logic';

/**
 * Which link videos are being read right now (progress for the row under the camera, and a Stop
 * that reaches the reader). The video reader reports here; the Ask screen shows it. Held in
 * memory only. Tested in __tests__/live-status-test.ts.
 */
type Entry = ReadingVideo & { stop?: () => void };

class VideoReading {
  private items = new Map<number, Entry>();
  private listeners = new Set<(rows: ReadingVideo[]) => void>();

  /** Adds or updates a video being read. `stop` is called by the row's Stop. */
  put(v: ReadingVideo, stop?: () => void) {
    const prev = this.items.get(v.id);
    this.items.set(v.id, { ...prev, ...v, stop: stop ?? prev?.stop });
    this.emit();
  }

  /** Done, stopped or failed: the row goes. */
  done(id: number) {
    if (this.items.delete(id)) this.emit();
  }

  /** The row's Stop: asks the reader to stop, and the row goes at once. */
  stop(id: number) {
    const e = this.items.get(id);
    if (!e) return;
    try {
      e.stop?.();
    } finally {
      this.done(id);
    }
  }

  get all(): ReadingVideo[] {
    return [...this.items.values()].map((e) => ({
      id: e.id,
      title: e.title,
      progress: e.progress,
    }));
  }

  subscribe(l: (rows: ReadingVideo[]) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private emit() {
    const rows = this.all;
    this.listeners.forEach((l) => l(rows));
  }
}

export const videoReading = new VideoReading();
