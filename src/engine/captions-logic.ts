/**
 * Live captions: what is being said, as large text, for someone who can't hear it well. The
 * lines come from the microphone loop while the captions screen is open (Android: `onCaption`
 * per line with its voiceprint, and the line being said as it is said; iPhone: Apple's
 * on-device speech, one running text). Everything here is held in memory for the screen only:
 * nothing is saved unless the user taps Keep. Pure; tested.
 */
import { t } from '@/i18n';
import {
  addToCentroid,
  canStartNewVoice,
  matchSpeaker,
  type Speaker,
  VOICE_RULES,
} from '@/memory/voices';

/** Text sizes the user steps through (points); the screen remembers the last one. */
export const CAPTION_SIZES = [22, 28, 36, 46, 58, 72] as const;
export const DEFAULT_CAPTION_SIZE = 36;

/** The next size up or down from [size], staying within the list. */
export function stepSize(size: number, up: boolean): number {
  const at = CAPTION_SIZES.reduce(
    (best, s, i) => (Math.abs(s - size) < Math.abs(CAPTION_SIZES[best] - size) ? i : best),
    0,
  );
  return CAPTION_SIZES[Math.min(CAPTION_SIZES.length - 1, Math.max(0, at + (up ? 1 : -1)))];
}

/** A stored size read back: one from the list, else the default. */
export const savedSize = (v: string | null | undefined): number => {
  const n = Number(v);
  return (CAPTION_SIZES as readonly number[]).includes(n) ? n : DEFAULT_CAPTION_SIZE;
};

/** Lines kept on screen (older ones scroll away for good). */
export const MAX_CAPTION_LINES = 400;

/** A voice the phone already knows (the owner, a person with a page), read only. */
export type KnownVoice = { id: number; centroid: number[]; isOwner: boolean; label: string };

export type CaptionLine = {
  at: number;
  durationMs: number;
  text: string;
  /** Who said it: a key for the voice ("k12" known, "s2" this session), or null if not told. */
  who: string | null;
  label: string | null;
};

/** Consecutive lines of one voice, as shown: a speaker change starts a new block. */
export type CaptionBlock = { key: string; label: string | null; text: string };

/**
 * Tells the voices of one captions session apart, in memory only. A voice the phone knows is
 * called by its name ("You", "Sam"); any other is "Speaker 2", "Speaker 3"… for this session
 * (the owner, when known, is the first speaker). Nothing is learned or stored: known voices
 * are only read, and the session's own voices are forgotten when the screen closes.
 */
export class CaptionVoices {
  private session: (Speaker & { label: string })[] = [];
  private nextNo: number;

  constructor(private readonly known: KnownVoice[] = []) {
    this.nextNo = known.some((k) => k.isOwner) ? 2 : 1;
  }

  /** Who said a line with this voiceprint; null when it can't be told (no or too short a clip). */
  assign(
    voice: number[] | null,
    durationMs: number,
    at: number,
  ): { who: string; label: string } | null {
    if (!voice?.length) return null;
    const all: Speaker[] = [
      ...this.known.map((k) => ({ id: k.id, centroid: k.centroid, count: 99, isOwner: k.isOwner })),
      ...this.session,
    ];
    const hit = matchSpeaker(voice, all, VOICE_RULES, at);
    if (hit) {
      const mine = this.session.find((s) => s.id === hit.id);
      if (mine) {
        // Learned for this session only, from clips long enough to trust.
        if (canStartNewVoice(durationMs)) {
          mine.centroid = addToCentroid(mine, voice);
          mine.count++;
        }
        mine.lastAt = at;
        return { who: `s${-mine.id}`, label: mine.label };
      }
      const k = this.known.find((x) => x.id === hit.id);
      if (k) return { who: `k${k.id}`, label: k.label };
    }
    // A short clip doesn't start a new voice: it would split one person into several.
    if (!canStartNewVoice(durationMs)) return null;
    const no = this.nextNo++;
    const s = {
      id: -no,
      centroid: voice,
      count: 1,
      isOwner: false,
      lastAt: at,
      label: `Speaker ${no}`,
    };
    this.session.push(s);
    return { who: `s${no}`, label: s.label };
  }
}

/** What the screen shows: the lines so far and the one being said. */
export class CaptionSession {
  private lines: CaptionLine[] = [];
  private live: { at: number; text: string } | null = null;
  /** iPhone: one running text (no lines, no speakers). */
  private running = '';
  private voices: CaptionVoices;
  private listeners = new Set<() => void>();

  constructor(known: KnownVoice[] = []) {
    this.voices = new CaptionVoices(known);
  }

  /** A new session: nothing of the last one is left. */
  reset(known: KnownVoice[] = []) {
    this.lines = [];
    this.live = null;
    this.running = '';
    this.voices = new CaptionVoices(known);
    this.changed();
  }

  /** A line the microphone loop finished. */
  add(e: { at: number; durationMs: number; text: string; voice: number[] | null }) {
    const text = e.text.trim();
    if (!text) return;
    const v = this.voices.assign(e.voice, e.durationMs, e.at);
    this.lines.push({
      at: e.at,
      durationMs: e.durationMs,
      text,
      who: v?.who ?? null,
      label: v?.label ?? null,
    });
    this.lines.sort((a, b) => a.at - b.at);
    if (this.lines.length > MAX_CAPTION_LINES) this.lines = this.lines.slice(-MAX_CAPTION_LINES);
    // The words so far of this same line are replaced by it.
    if (this.live && this.live.at < e.at + e.durationMs) this.live = null;
    this.changed();
  }

  /** The words so far of the line being said, begun at [at]. One that is already a line is dropped. */
  partial(text: string, at: number) {
    const last = this.lines.at(-1);
    if (last && at < last.at + last.durationMs) return;
    this.live = { at, text: text.trim() };
    this.changed();
  }

  /** iPhone: everything heard so far, as one text. */
  setRunning(text: string) {
    this.running = text.trim();
    this.changed();
  }

  get empty(): boolean {
    return !this.lines.length && !this.live?.text && !this.running;
  }

  /** The words of the line being said (shown after the last block). */
  get liveText(): string {
    return this.live?.text ?? '';
  }

  /**
   * The lines as blocks: a new block when the voice changes. A line whose voice can't be told
   * stays with the block before it (a short "yes" doesn't look like a new speaker).
   */
  blocks(): CaptionBlock[] {
    const out: (CaptionBlock & { who: string | null })[] = [];
    for (const l of this.lines) {
      const prev = out.at(-1);
      if (prev && (l.who == null || l.who === prev.who)) prev.text += ` ${l.text}`;
      else if (prev && prev.who == null) {
        // The block so far had no voice: it takes this line's.
        prev.text += ` ${l.text}`;
        prev.who = l.who;
        prev.label = l.label;
      } else out.push({ key: `${l.at}`, label: l.label, text: l.text, who: l.who });
    }
    if (this.running) out.push({ key: 'running', label: null, text: this.running, who: null });
    return out.map(({ key, label, text }) => ({ key, label, text }));
  }

  /** When the newest line was said (0 when none). */
  get lastAt(): number {
    return Math.max(this.lines.at(-1)?.at ?? 0, this.live?.at ?? 0);
  }

  /** The captions as text, to keep as a note: one paragraph per block, with who said it. */
  transcript(): string {
    return this.blocks()
      .map((b) => (b.label ? `${b.label}: ${b.text}` : b.text))
      .join('\n');
  }

  subscribe(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private changed() {
    this.listeners.forEach((l) => l());
  }
}

/** The title of a kept transcript ("Captions, 5 Dec, 14:10"). */
export function keptTitle(at: number): string {
  const d = new Date(at);
  const day = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `Captions, ${day}, ${time}`;
}

/** What the line under the captions says about what happens to them. */
export function captionsFooter(o: {
  ios: boolean;
  listening: boolean;
  offRecord: boolean;
}): string {
  if (o.ios) return t('Shown here only. Nothing is saved unless you tap Keep.');
  if (o.listening && !o.offRecord)
    return t(
      'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.',
    );
  return t('Shown here only. Nothing is saved unless you tap Keep.');
}

/** Captions this old or newer are still "what I just heard". */
export const RECENT_CAPTIONS_MS = 10 * 60_000;

/**
 * What the captions screen heard lately, as a line for the sorter: while it is open, or for a few
 * minutes after. "What did I just hear?" right after Live captions reopened the captions
 * screen (Pixel 5, 8 Dec): told what it holds, the model sees the question is about it. Empty
 * when nothing was heard lately.
 */
export function captionsContext(text: string, lastAt: number, open: boolean, now: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || (!open && now - lastAt > RECENT_CAPTIONS_MS)) return '';
  return `Context, not the request: live captions ${open ? 'are open' : 'were just open'} and heard speech, which is in memory. A question about what was just said or heard is memory; asking to show or open the captions is still the listening tool.\n`;
}
