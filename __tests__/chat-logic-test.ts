import { readFileSync } from 'fs';
import { join } from 'path';
import {
  dictationIdle,
  DICTATION_IDLE_MS,
  DICTATION_NO_WORDS_MS,
  exchangeToMessages,
  historyToMessages,
  dictationText,
  editedDuringDictation,
  isMicTap,
  slidOff,
  withinMs,
  startDictation,
  mediaForAnswer,
  partialStatus,
  NOT_HEARD_AFTER_BARGE,
  patchMessage,
  quietAfterBargeIn,
  settlePending,
  shouldSpeak,
  withoutOffRecord,
  timingLine,
  type ChatMessage,
} from '@/features/ask/chat-logic';

describe('settlePending: once an answer is over, no bubble is left "being written"', () => {
  const q: ChatMessage = { id: 'u1', role: 'user', text: 'set an alarm and text Sam', at: 1 };
  test('an empty part bubble left pending is marked stopped (no pulsing dot for good)', () => {
    const left: ChatMessage = { id: 'a1', role: 'assistant', text: '', at: 1, pending: true };
    const done: ChatMessage = { id: 'a1p1', role: 'assistant', text: 'Texted Sam.', at: 2 };
    const out = settlePending([q, left, done]);
    expect(out[1]).toMatchObject({ pending: false, stopped: true });
    expect(out[2]).toBe(done);
  });
  test('one with words keeps them and is not marked stopped; a failed one keeps its line', () => {
    const words: ChatMessage = { id: 'a1', role: 'assistant', text: 'Alarm', at: 1, pending: true };
    const failed: ChatMessage = {
      id: 'a2',
      role: 'assistant',
      text: '',
      at: 2,
      pending: true,
      failed: { message: 'failed' },
    };
    const [a, b] = settlePending([words, failed]);
    expect(a).toMatchObject({ text: 'Alarm', pending: false });
    expect(a.stopped).toBeUndefined();
    expect(b).toMatchObject({ pending: false, failed: { message: 'failed' } });
    expect(b.stopped).toBeUndefined();
  });
  test('nothing pending: the same array (no re-render)', () => {
    const msgs = [q];
    expect(settlePending(msgs)).toBe(msgs);
  });
});

test('a saved exchange becomes a question and an answer bubble', () => {
  const [q, a] = exchangeToMessages({
    id: 3,
    at: 10,
    text: 'Q: where are my keys?\nA: On the desk.\nBy the lamp.',
  });
  expect(q).toMatchObject({ role: 'user', text: 'where are my keys?', at: 10 });
  expect(a).toMatchObject({ role: 'assistant', text: 'On the desk.\nBy the lamp.' });
});

test('photo exchanges carry their photo; other rows are skipped', () => {
  const [q] = exchangeToMessages({
    id: 1,
    at: 5,
    text: 'Q: what is this?\nA: A mug.',
    photoPath: '/p/5.jpg',
  });
  expect(q.media).toEqual([{ momentAt: 5, kind: 'photo', path: '/p/5.jpg' }]);
  expect(exchangeToMessages({ id: 2, at: 6, text: 'just speech' })).toEqual([]);
});

test('history reads oldest first', () => {
  const msgs = historyToMessages([
    { id: 2, at: 200, text: 'Q: second\nA: 2' },
    { id: 1, at: 100, text: 'Q: first\nA: 1' },
  ]);
  expect(msgs.map((m) => m.text)).toEqual(['first', '1', 'second', '2']);
});

test('voice in, voice out; headphones always speak; off means never', () => {
  expect(shouldSpeak({ spoken: true, headphones: false, enabled: true })).toBe(true);
  expect(shouldSpeak({ spoken: false, headphones: false, enabled: true })).toBe(false);
  expect(shouldSpeak({ spoken: false, headphones: true, enabled: true })).toBe(true);
  expect(shouldSpeak({ spoken: true, headphones: true, enabled: false })).toBe(false);
});

test('a short mic press is a tap, a long one is hold-to-talk', () => {
  expect(isMicTap(1000, 1200)).toBe(true);
  expect(isMicTap(1000, 2000)).toBe(false);
});

test('a held mic let go far from where it began is the slide to cancel; a wobble is not', () => {
  expect(slidOff({ x: 100, y: 500 }, { x: 110, y: 490 })).toBe(false);
  expect(slidOff({ x: 100, y: 500 }, { x: 20, y: 500 })).toBe(true);
  expect(slidOff({ x: 100, y: 500 }, { x: 100, y: 400 })).toBe(true);
});

test('sending waits for the final words, but only so long', async () => {
  await expect(withinMs(Promise.resolve('all of it'), 50)).resolves.toBe('all of it');
  await expect(withinMs(new Promise(() => {}), 10)).resolves.toBeNull();
  await expect(withinMs(Promise.reject(new Error('mic')), 50)).rejects.toThrow('mic');
});

test('dictation: heard words go after what was in the box, with one space', () => {
  expect(dictationText(startDictation(''), '  what time is it ')).toBe('What time is it');
  expect(dictationText(startDictation('Remind me'), 'at six')).toBe('Remind me at six');
  // Already punctuated text is left as heard; a finished lower-case line gets a stop or question mark.
  expect(dictationText(startDictation(''), 'What time is it?', true)).toBe('What time is it?');
  expect(dictationText(startDictation(''), 'what time is it', true)).toBe('What time is it?');
  expect(dictationText(startDictation(''), 'i need milk', true)).toBe('I need milk.');
  expect(dictationText(startDictation('Line one\n'), 'line two')).toBe('Line one\nline two');
  // Nothing heard yet: the box is unchanged.
  expect(dictationText(startDictation('Hi '), '')).toBe('Hi ');
});

test('dictation: an edit mid-dictation is kept and only later words are added', () => {
  let d = { ...startDictation(''), heard: 'call mom' };
  d = editedDuringDictation(d, 'Call Mum');
  expect(dictationText(d, 'call mom')).toBe('Call Mum');
  expect(dictationText(d, 'call mom tonight at six')).toBe('Call Mum tonight at six');
  // A second edit counts the words heard by then.
  d = editedDuringDictation({ ...d, heard: 'call mom tonight' }, 'Call Mum tonight,');
  expect(dictationText(d, 'call mom tonight at six')).toBe('Call Mum tonight, at six');
});

test('an answer shows the saved photo it re-read, plus engine media, without duplicates', () => {
  const sources = [
    { at: 50, photoPath: '/p/50.jpg' },
    { at: 60, photoPath: null },
  ];
  expect(mediaForAnswer({ usedPhoto: '/p/50.jpg', sources })).toEqual([
    { momentAt: 50, kind: 'photo', path: '/p/50.jpg' },
  ]);
  expect(mediaForAnswer({ usedPhoto: null, sources })).toBeUndefined();
  const video = { momentAt: 70, kind: 'video' as const, path: '/v/1.mp4' };
  expect(mediaForAnswer({ usedPhoto: null, sources, media: [video] })).toEqual([video]);
  expect(
    mediaForAnswer({
      usedPhoto: '/p/50.jpg',
      sources,
      media: [{ momentAt: 50, kind: 'photo', path: '/p/50.jpg' }],
    }),
  ).toHaveLength(1);
});

test('leaving Off the record removes what was said in it', () => {
  const msgs: ChatMessage[] = [
    { id: 'a', role: 'user', text: 'kept', at: 1 },
    { id: 'b', role: 'user', text: 'secret', at: 2, offRecord: true },
  ];
  expect(withoutOffRecord(msgs).map((m) => m.id)).toEqual(['a']);
  expect(patchMessage(msgs, 'a', { text: 'edited' })[0].text).toBe('edited');
  expect(patchMessage(msgs, 'zz', { text: 'x' })).toEqual(msgs);
});

test('live words show while talking, trimmed to the last few', () => {
  expect(partialStatus('  ')).toBe('Listening…');
  expect(partialStatus('what time is it')).toBe('“what time is it…”');
  const long = Array.from({ length: 20 }, (_, i) => `w${i}`).join(' ');
  expect(partialStatus(long, 3)).toBe('“…w17 w18 w19…”');
});

describe('nothing heard after talking over an answer', () => {
  const q: ChatMessage = { id: 'u1', role: 'user', text: 'time in Tokyo?', at: 1 };
  it('fills the empty stopped answer with a plain line', () => {
    const empty: ChatMessage = { id: 'a1', role: 'assistant', text: '', at: 1, stopped: true };
    const out = quietAfterBargeIn([q, empty], 'a1', 5);
    expect(out).toHaveLength(2);
    expect(out[1].text).toBe(NOT_HEARD_AFTER_BARGE);
  });
  it('keeps a part-answer and adds the line after it', () => {
    const part: ChatMessage = { id: 'a1', role: 'assistant', text: 'It is', at: 1, stopped: true };
    const out = quietAfterBargeIn([q, part], 'a1', 5);
    expect(out[1].text).toBe('It is');
    expect(out[2]).toMatchObject({ role: 'assistant', text: NOT_HEARD_AFTER_BARGE });
  });
  it('with no answer to point at, still says it', () => {
    expect(quietAfterBargeIn([], null, 5).at(-1)?.text).toBe(NOT_HEARD_AFTER_BARGE);
  });
});

test('the memory tick backs off while idle and comes back after work', () => {
  const { nextMemoryTickMs } = jest.requireActual('@/features/ask/chat-logic');
  expect(nextMemoryTickMs(30_000, false)).toBe(60_000);
  expect(nextMemoryTickMs(60_000, false)).toBe(120_000);
  expect(nextMemoryTickMs(120_000, false)).toBe(120_000);
  expect(nextMemoryTickMs(120_000, true)).toBe(30_000);
});

describe('timingLine: the long-press details line', () => {
  test('thinking and answer time, in whole seconds', () => {
    expect(timingLine({ thoughtMs: 7_400, answerMs: 12_000 })).toBe(
      'Thought 7 s · answered in 12 s',
    );
    expect(timingLine({ thoughtMs: 300, answerMs: 600 })).toBe('Thought <1 s · answered in <1 s');
  });
  test('no thinking time known: the answer time alone; nothing timed: no line', () => {
    expect(timingLine({ thoughtMs: 0, answerMs: 5_000 })).toBe('Answered in 5 s');
    expect(timingLine(undefined)).toBeUndefined();
    expect(timingLine({ thoughtMs: 0, answerMs: 0 })).toBeUndefined();
  });
});

describe('dictation never runs unattended', () => {
  test('ends when quiet, sooner with no words at all', () => {
    expect(dictationIdle({ startedAt: 0, lastWordAt: null, now: DICTATION_NO_WORDS_MS - 1 })).toBe(
      false,
    );
    expect(dictationIdle({ startedAt: 0, lastWordAt: null, now: DICTATION_NO_WORDS_MS })).toBe(
      true,
    );
    expect(
      dictationIdle({ startedAt: 0, lastWordAt: 5000, now: 5000 + DICTATION_IDLE_MS - 1 }),
    ).toBe(false);
    expect(dictationIdle({ startedAt: 0, lastWordAt: 5000, now: 5000 + DICTATION_IDLE_MS })).toBe(
      true,
    );
  });

  test('only the composer mic opens a dictation, and the start is logged with its trigger', () => {
    const src: string = readFileSync(
      join(__dirname, '..', 'src/features/ask/AskScreen.tsx'),
      'utf8',
    );
    // Every call that sets dictate (the 3rd argument) names a trigger; no other caller dictates.
    const calls = [...src.matchAll(/holdStart\(([^;]*?)\);/gs)].map((m) =>
      m[1].replace(/\s+/g, ' '),
    );
    const dictating = calls.filter((c) => c.includes('!handsFreeMode'));
    expect(dictating).toHaveLength(2);
    expect(dictating.every((c) => /'mic-(press|activate)'/.test(c))).toBe(true);
    expect(src).toContain('[listen] dictation start: trigger=mic-press');
    expect(src).toContain('[listen] dictation start: trigger=mic-activate');
    expect(src).toContain('dictation start refused: no user action');
  });
});
