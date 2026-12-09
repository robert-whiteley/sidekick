/**
 * Subtitles for what the phone is playing (src/engine/subtitles.ts), with the phone's capture,
 * the speech-to-text and the model stubbed: what is said where it can't work, that Android's
 * prompt is the only way it starts, that lines are translated one at a time with the
 * interpreter's turn, and that nothing is asked of the model for the owner's own language or
 * while the phone is hot.
 */
import { Platform } from 'react-native';

import { captions } from '@/engine/captions';
import { captionSource, setCaptionSource } from '@/engine/captions-state';
import { interpretLanguage } from '@/engine/interpreter-logic';
import { pendingQuestions } from '@/engine/pending-question';
import {
  LineQueue,
  MAX_WAITING_LINES,
  NO_PLAYBACK_DISABLED,
  NO_PLAYBACK_IOS,
  startProblem,
  subtitlesTitle,
} from '@/engine/subtitles-logic';
import {
  canSubtitlePlaying,
  openSubtitles,
  startSubtitles,
  stopSubtitles,
  subtitlesOn,
} from '@/engine/subtitles';

const mockNative = {
  supported: true,
  result: 'started',
  started: [] as string[][],
  stopped: 0,
  listeners: {} as Record<string, (e: never) => void>,
};
const mockAsk = jest.fn();
const mockPush = jest.fn();
const mockFeature = { on: true };
const mockPhone = { level: 'cool', downloaded: true, mic: true };

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    playbackCaptureSupported: () => mockNative.supported,
    playbackCaptureStart: async (...a: string[]) => {
      mockNative.started.push(a);
      return mockNative.result;
    },
    playbackCaptureStop: () => {
      mockNative.stopped++;
    },
    addListener: (name: string, l: (e: never) => void) => {
      mockNative.listeners[name] = l;
      return { remove: () => delete mockNative.listeners[name] };
    },
  },
}));
jest.mock('@/engine/subtitles-logic', () => {
  const actual = jest.requireActual('@/engine/subtitles-logic');
  return Object.defineProperty({ ...actual }, 'PHONE_AUDIO_SUBTITLES', {
    enumerable: true,
    get: () => mockFeature.on,
  });
});
jest.mock('expo-router', () => ({ router: { push: (p: string) => mockPush(p) } }));
jest.mock('expo-camera', () => ({
  Camera: {
    getMicrophonePermissionsAsync: async () => ({ granted: mockPhone.mic }),
    requestMicrophonePermissionsAsync: async () => ({ granted: mockPhone.mic }),
  },
}));
jest.mock('@/engine/llm', () => ({
  askLlm: (prompt: string, _i: null, onText: (t: string) => void, opts: unknown) =>
    mockAsk(prompt, onText, opts),
  ensureLlm: async () => {},
}));
jest.mock('@/engine/background-budget', () => ({ thermalLevel: () => mockPhone.level }));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => mockPhone.downloaded }));
jest.mock('@/engine/interpreter', () => ({ sttFilesFor: () => [{ name: 'model' }] }));
jest.mock('@/engine/captions', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const logic = require('@/engine/captions-logic') as typeof import('@/engine/captions-logic');
  return { captions: new logic.CaptionSession() };
});

const german = interpretLanguage('de')!;
const english = interpretLanguage('en')!;
const shown = () => captions.blocks().map((b) => b.text);
const line = (text: string, at = Date.now()) =>
  mockNative.listeners.onPlaybackLine?.({ at, text } as never);
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  Platform.OS = 'android';
  Object.assign(mockNative, { supported: true, result: 'started', started: [], stopped: 0 });
  Object.assign(mockPhone, { level: 'cool', downloaded: true, mic: true });
  mockAsk.mockReset().mockResolvedValue({ text: 'HEARD: YES\nSAY: Good evening.' });
  mockPush.mockReset();
  pendingQuestions.clear();
  setCaptionSource({ kind: 'mic' });
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => stopSubtitles());

describe('the pure parts', () => {
  it('the queue keeps the newest lines and counts what it lets go', () => {
    const q = new LineQueue<number>();
    for (let i = 0; i < MAX_WAITING_LINES + 3; i++) q.push(i);
    expect(q.size).toBe(MAX_WAITING_LINES);
    expect(q.dropped).toBe(3);
    expect(q.next()).toBe(3);
  });
  it('every way the start can fail has plain words; started has none', () => {
    expect(startProblem('started')).toBeNull();
    for (const r of ['denied', 'unsupported', 'no_mic_permission', 'failed', 'anything'])
      expect(startProblem(r)).toMatch(/\w/);
    expect(startProblem('denied')).toMatch(/Android asks/);
  });
  it('the title names both languages, or one when nothing is translated', () => {
    expect(subtitlesTitle(german, english)).toBe('Subtitles: German → English');
    expect(subtitlesTitle(english, english)).toBe('Subtitles: English');
  });
});

describe('while the feature is off (no mediaProjection in this build)', () => {
  beforeEach(() => {
    mockFeature.on = false;
  });
  afterEach(() => {
    mockFeature.on = true;
  });
  it('the source is not offered, and the tool says it is not available', () => {
    Platform.OS = 'android';
    expect(canSubtitlePlaying()).toBe(false);
    expect(openSubtitles('German')).toBe(NO_PLAYBACK_DISABLED);
    expect(mockPush).not.toHaveBeenCalled();
  });
  it('starting never reaches the phone', async () => {
    setCaptionSource({ kind: 'playing', language: german });
    expect(await startSubtitles()).toBe(NO_PLAYBACK_DISABLED);
    expect(mockNative.started).toEqual([]);
  });
});

describe('asked for in the chat', () => {
  it('on an iPhone it says what an iPhone does not allow, and opens nothing', () => {
    Platform.OS = 'ios';
    expect(openSubtitles('German')).toBe(NO_PLAYBACK_IOS);
    expect(mockPush).not.toHaveBeenCalled();
  });
  it('before Android 10 it says so', () => {
    mockNative.supported = false;
    expect(openSubtitles('German')).toMatch(/Android 10 or later/);
  });
  it('opens the captions screen for the language that is not the owner’s', () => {
    expect(openSubtitles('German and English')).toMatch(/^Subtitles: German → English/);
    expect(captionSource()).toEqual({ kind: 'playing', language: german });
    expect(mockPush).toHaveBeenCalledWith('/captions');
  });
  it('asks which language it is in when only the owner’s was named; the reply may be it', () => {
    expect(openSubtitles('English')).toBe('Which language is it in?');
    expect(mockPush).not.toHaveBeenCalled();
    const back = pendingQuestions.take('English');
    expect(back).toEqual({ tool: 'translate', args: { playing: true, to: 'English' } });
    expect(openSubtitles('English')).toMatch(/^Subtitles: English/);
    expect(captionSource()).toEqual({ kind: 'playing', language: english });
  });
  it('a language it has no speech model for is refused plainly', () => {
    expect(openSubtitles('Klingon')).toMatch(/can't subtitle Klingon/);
  });
});

describe('on the screen', () => {
  it('starts only through Android’s prompt, and says why when the answer was no', async () => {
    setCaptionSource({ kind: 'playing', language: german });
    mockNative.result = 'denied';
    expect(await startSubtitles()).toMatch(/You said no/);
    expect(subtitlesOn()).toBe(false);
    mockNative.result = 'started';
    expect(await startSubtitles()).toBeNull();
    expect(subtitlesOn()).toBe(true);
    // The interpreter's speech-to-text for German, told the language.
    expect(mockNative.started.at(-1)?.[2]).toBe('de');
  });
  it('needs the language’s speech model on the phone first', async () => {
    setCaptionSource({ kind: 'playing', language: german });
    mockPhone.downloaded = false;
    expect(await startSubtitles()).toMatch(/German speech model isn’t on this phone/);
    expect(mockNative.started).toEqual([]);
  });
  it('translates each line with the interpreter’s turn and shows the translation', async () => {
    setCaptionSource({ kind: 'playing', language: german });
    await startSubtitles();
    line('Guten Abend.');
    await settle();
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(mockAsk.mock.calls[0][0]).toContain('Guten Abend.');
    expect(mockAsk.mock.calls[0][2]).toMatchObject({ scratch: true });
    expect(shown()).toEqual(['Good evening.']);
  });
  it('shows nothing for a line the model says was not the language (music, noise)', async () => {
    setCaptionSource({ kind: 'playing', language: german });
    await startSubtitles();
    mockAsk.mockResolvedValue({ text: 'HEARD: NO' });
    line('la la la');
    await settle();
    expect(shown()).toEqual([]);
  });
  it('lets old lines go when talk is faster than the model, newest kept', async () => {
    setCaptionSource({ kind: 'playing', language: german });
    await startSubtitles();
    let release: (v: { text: string }) => void = () => {};
    mockAsk.mockImplementationOnce(() => new Promise((r) => (release = r)));
    for (let i = 1; i <= 6; i++) line(`Satz ${i}`, 1000 * i);
    release({ text: 'SAY: one' });
    await settle();
    await settle();
    // The first (already with the model) and the last two that still waited.
    const prompts = mockAsk.mock.calls.map((c) => c[0] as string);
    expect(prompts).toHaveLength(3);
    expect(prompts[1]).toContain('Satz 5');
    expect(prompts[2]).toContain('Satz 6');
    for (const n of [2, 3, 4]) expect(prompts.join('\n')).not.toContain(`Satz ${n}`);
  });
  it('the owner’s own language is shown as heard: the model is never asked', async () => {
    setCaptionSource({ kind: 'playing', language: english });
    await startSubtitles();
    expect(mockNative.started.at(-1)?.[0]).toBe('main');
    line('Good evening and welcome.');
    await settle();
    expect(mockAsk).not.toHaveBeenCalled();
    expect(shown()).toEqual(['Good evening and welcome.']);
  });
  it('while the phone is hot, lines are shown untranslated and the model rests', async () => {
    setCaptionSource({ kind: 'playing', language: german });
    await startSubtitles();
    mockPhone.level = 'hot';
    line('Guten Abend.');
    await settle();
    expect(mockAsk).not.toHaveBeenCalled();
    expect(shown()).toEqual(['Guten Abend.']);
  });
  it('stops when Android ends the capture, and Stop ends it on the phone', async () => {
    setCaptionSource({ kind: 'playing', language: german });
    await startSubtitles();
    mockNative.listeners.onPlaybackState?.({ on: false, reason: 'ended by Android' } as never);
    expect(subtitlesOn()).toBe(false);
    await startSubtitles();
    stopSubtitles();
    expect(subtitlesOn()).toBe(false);
    expect(mockNative.stopped).toBeGreaterThanOrEqual(2);
    line('Noch ein Satz.');
    await settle();
    expect(mockAsk).not.toHaveBeenCalled();
  });
});
