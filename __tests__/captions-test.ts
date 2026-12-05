/**
 * Live captions (captions-logic.ts): lines as blocks by speaker, the line being said, text
 * sizes, and what is kept. In memory only; made-up voices.
 */
import {
  CAPTION_SIZES,
  CaptionSession,
  captionsFooter,
  CaptionVoices,
  DEFAULT_CAPTION_SIZE,
  MAX_CAPTION_LINES,
  savedSize,
  stepSize,
} from '@/engine/captions-logic';
import { TOOLS, validateCall } from '@/engine/tools-logic';

/** A made-up voiceprint pointing along axis [i] (with a little of [j]). */
const voice = (i: number, j = -1): number[] =>
  Array.from({ length: 8 }, (_, k) => (k === i ? 1 : k === j ? 0.15 : 0));

const OWNER = { id: 1, centroid: voice(0), isOwner: true, label: 'You' };
const SAM = { id: 7, centroid: voice(1), isOwner: false, label: 'Sam' };

describe('text size', () => {
  it('steps through the sizes and stops at the ends', () => {
    expect(stepSize(DEFAULT_CAPTION_SIZE, true)).toBe(46);
    expect(stepSize(DEFAULT_CAPTION_SIZE, false)).toBe(28);
    expect(stepSize(CAPTION_SIZES[0], false)).toBe(CAPTION_SIZES[0]);
    expect(stepSize(72, true)).toBe(72);
  });
  it('reads back only a size from the list', () => {
    expect(savedSize('46')).toBe(46);
    expect(savedSize('47')).toBe(DEFAULT_CAPTION_SIZE);
    expect(savedSize(null)).toBe(DEFAULT_CAPTION_SIZE);
  });
  it('goes large enough to read at arm’s length', () => {
    expect(Math.max(...CAPTION_SIZES)).toBeGreaterThanOrEqual(64);
  });
});

describe('who is talking', () => {
  it('names a known voice and numbers the others for this session', () => {
    const v = new CaptionVoices([OWNER, SAM]);
    expect(v.assign(voice(0, 3), 3000, 1)).toEqual({ who: 'k1', label: 'You' });
    expect(v.assign(voice(1), 3000, 2)).toEqual({ who: 'k7', label: 'Sam' });
    // A new voice: the owner is the first speaker, so this is Speaker 2.
    expect(v.assign(voice(4), 3000, 3)).toEqual({ who: 's2', label: 'Speaker 2' });
    expect(v.assign(voice(5), 3000, 4)).toEqual({ who: 's3', label: 'Speaker 3' });
    // Heard again, a little different: the same speaker.
    expect(v.assign(voice(4, 6), 3000, 5)).toEqual({ who: 's2', label: 'Speaker 2' });
  });
  it('starts at Speaker 1 when the owner’s voice is not known', () => {
    expect(new CaptionVoices([]).assign(voice(2), 3000, 1)?.label).toBe('Speaker 1');
  });
  it('does not make a new speaker from a short clip or no voiceprint', () => {
    const v = new CaptionVoices([OWNER]);
    expect(v.assign(voice(4), 800, 1)).toBeNull();
    expect(v.assign(null, 5000, 2)).toBeNull();
    expect(v.assign(voice(4), 3000, 3)?.label).toBe('Speaker 2');
  });
});

describe('the captions shown', () => {
  const line = (at: number, text: string, v: number[] | null, durationMs = 3000) => ({
    at,
    durationMs,
    text,
    voice: v,
  });

  it('starts a new block when the speaker changes', () => {
    const s = new CaptionSession([OWNER]);
    s.add(line(1000, 'Shall we start?', voice(0)));
    s.add(line(5000, 'Yes, go ahead.', voice(4)));
    s.add(line(9000, 'I have the figures.', voice(4, 6)));
    s.add(line(13000, 'Good.', voice(0)));
    expect(s.blocks().map((b) => [b.label, b.text])).toEqual([
      ['You', 'Shall we start?'],
      ['Speaker 2', 'Yes, go ahead. I have the figures.'],
      ['You', 'Good.'],
    ]);
  });

  it('keeps a line whose voice is not told with the block before it', () => {
    const s = new CaptionSession([OWNER]);
    s.add(line(1000, 'Is that right?', voice(0)));
    s.add(line(5000, 'Yes.', null, 500));
    expect(s.blocks()).toHaveLength(1);
    expect(s.blocks()[0].text).toBe('Is that right? Yes.');
  });

  it('gives a block with no voice the voice of the line after it', () => {
    const s = new CaptionSession([OWNER]);
    s.add(line(1000, 'Hm.', null, 400));
    s.add(line(3000, 'Let me think about that.', voice(0)));
    expect(s.blocks().map((b) => [b.label, b.text])).toEqual([
      ['You', 'Hm. Let me think about that.'],
    ]);
  });

  it('shows the line being said, and replaces it with the line itself', () => {
    const s = new CaptionSession();
    s.partial('I think we', 10_000);
    expect(s.liveText).toBe('I think we');
    expect(s.empty).toBe(false);
    s.add(line(10_000, 'I think we should go.', null));
    expect(s.liveText).toBe('');
    // Words so far that arrive late, for a line already shown, are dropped.
    s.partial('I think we should', 10_200);
    expect(s.liveText).toBe('');
    s.partial('And then', 14_000);
    expect(s.liveText).toBe('And then');
  });

  it('holds only the newest lines', () => {
    const s = new CaptionSession();
    for (let i = 0; i < MAX_CAPTION_LINES + 20; i++) s.add(line(i * 1000, `w${i}`, null));
    const text = s.blocks()[0].text.split(' ');
    expect(text).toHaveLength(MAX_CAPTION_LINES);
    expect(text[0]).toBe('w20');
  });

  it('keeps as text with who said what; a reset leaves nothing', () => {
    const s = new CaptionSession([OWNER]);
    s.add(line(1000, 'Hello.', voice(0)));
    s.add(line(5000, 'Hi there.', voice(4)));
    expect(s.transcript()).toBe('You: Hello.\nSpeaker 2: Hi there.');
    s.reset();
    expect(s.empty).toBe(true);
    expect(s.transcript()).toBe('');
  });

  it('iPhone: one running text', () => {
    const s = new CaptionSession();
    s.setRunning('so what I was saying is');
    expect(s.blocks()).toEqual([{ key: 'running', label: null, text: 'so what I was saying is' }]);
  });

  it('tells subscribers of every change', () => {
    const s = new CaptionSession();
    const seen = jest.fn();
    const off = s.subscribe(seen);
    s.partial('a', 1);
    s.add(line(1, 'a b', null));
    off();
    s.reset();
    expect(seen).toHaveBeenCalledTimes(2);
  });
});

describe('what the screen says is kept', () => {
  it('nothing, unless Keep; with Listen on, Listen keeps what it usually keeps', () => {
    expect(captionsFooter({ ios: false, listening: false, offRecord: false })).toMatch(
      /Nothing is saved unless you tap Keep/,
    );
    expect(captionsFooter({ ios: false, listening: true, offRecord: false })).toMatch(
      /Listen is on: it keeps what it usually keeps/,
    );
    expect(captionsFooter({ ios: true, listening: false, offRecord: false })).toMatch(
      /Nothing is saved/,
    );
  });
});

describe('asked for in the chat', () => {
  const tool = TOOLS.find((t) => t.name === 'listening')!;
  it('is the listening tool with captions set; Listen itself needs no new tool', () => {
    expect(tool.args.captions?.type).toBe('boolean');
    expect(validateCall({ tool: 'listening', args: { on: true, captions: true } })).toEqual({
      ok: true,
      args: { on: true, captions: true },
    });
    // Starting or stopping Listen is as it was: captions is optional.
    expect(validateCall({ tool: 'listening', args: { on: false } })).toMatchObject({ ok: true });
    expect(tool.args.captions?.desc).toMatch(/captions/);
  });
});
