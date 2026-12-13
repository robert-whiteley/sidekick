/**
 * The owner's feedback on the live build: composer buttons big enough and apart, the listening
 * state shown, Listen's first-use notice, and answer bubbles that carry their words for screen
 * readers.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { Composer, composerSizes, listeningClock, STOP_LINGER_MS } from '@/features/ask/Composer';
import {
  DICTATION_MAX_MS,
  MIC_TAP_MAX_MS,
  PAUSE_STOP_MS,
  pausedLongEnough,
  SILENT_STOP_MS,
} from '@/features/ask/chat-logic';
import { st } from '@/features/settings/registry-text';
import { listenIntroText, takeListenIntro } from '@/features/ask/listen-intro';
import { MessageBubble } from '@/features/ask/MessageBubble';
import { LIGHT } from '@/features/ask/theme';
import { HANDS_FREE_MAX_MS } from '@/engine/entry-points';
import { DEFAULTS } from '@/engine/settings';
import { settingById } from '@/engine/settings-registry';
import { plainText } from '@/ui/markdown-logic';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));

const TOUCH_MIN = 48;
const noop = () => {};

function composer(props: Partial<Parameters<typeof Composer>[0]> = {}) {
  return (
    <Composer
      theme={LIGHT}
      value=""
      onChange={noop}
      placeholder="Ask Sidekick"
      onSend={noop}
      answering={false}
      onStop={noop}
      micOn={false}
      onMicIn={noop}
      onMicOut={noop}
      onCamera={noop}
      onAttach={noop}
      {...props}
    />
  );
}

/** The drawn size and hit area of a composer button. */
function target(label: string | RegExp) {
  const el = screen.getByLabelText(label);
  const style = StyleSheet.flatten(el.props.style as ViewStyle) ?? {};
  return { width: Number(style.width), height: Number(style.height), hitSlop: el.props.hitSlop };
}

describe('composer buttons', () => {
  it('every control is at least a 48 dp target, with a gap between neighbours', async () => {
    expect(composerSizes().button).toBeGreaterThanOrEqual(TOUCH_MIN);
    expect(composerSizes().primary).toBeGreaterThanOrEqual(TOUCH_MIN);
    expect(composerSizes().gap).toBeGreaterThanOrEqual(8);
    const view = await render(composer());
    expect(target('Camera').width).toBeGreaterThanOrEqual(TOUCH_MIN);
    await view.rerender(composer({ value: 'hello', answering: true }));
    for (const label of ['Attach a file', 'Stop', 'Talk', 'Send']) {
      const t = target(label);
      expect(t.width).toBeGreaterThanOrEqual(TOUCH_MIN);
      expect(t.height).toBeGreaterThanOrEqual(TOUCH_MIN);
      // The button is its own hit area: nothing reaches over the gap onto its neighbour (Stop
      // used to sit flush against the mic, with hit areas that overlapped).
      expect(t.hitSlop).toBe(0);
    }
  });

  it('hands-free sizes are larger still, with the mic and send the largest', async () => {
    const large = composerSizes(true);
    expect(large.button).toBeGreaterThan(composerSizes().button);
    expect(large.primary).toBeGreaterThan(large.button);
    expect(large.gap).toBeGreaterThanOrEqual(composerSizes().gap);
    await render(composer({ large: true }));
    expect(target('Talk').width).toBe(large.primary);
    expect(target('Camera').width).toBe(large.button);
  });

  it('the mic is the main button until there is something to send', async () => {
    const view = await render(composer());
    const bg = (label: string) =>
      StyleSheet.flatten(screen.getByLabelText(label).props.style as ViewStyle)?.backgroundColor;
    expect(bg('Talk')).toBe(LIGHT.accent);
    expect(screen.queryByLabelText('Send')).toBeNull();
    await view.rerender(composer({ value: 'hello' }));
    expect(bg('Send')).toBe(LIGHT.accent);
    expect(bg('Talk')).not.toBe(LIGHT.accent);
    // Camera, attach and voice chat never hide while typing: the words have their own row above.
    expect(screen.getByLabelText('Camera')).toBeTruthy();
  });

  it('listening shows at once: a red mic, the time so far and how to end it', async () => {
    await render(composer({ micOn: true, micSince: Date.now() - 12_000, value: 'so far' }));
    const mic = screen.getByLabelText('Listening, tap when done');
    expect(StyleSheet.flatten(mic.props.style as ViewStyle)?.backgroundColor).toBe(LIGHT.danger);
    expect(screen.getByText('Listening 0:12')).toBeTruthy();
    expect(screen.getByText('Tap the mic when done')).toBeTruthy();
    expect(screen.queryByLabelText('Send')).toBeNull();
    expect(listeningClock(125_000)).toBe('2:05');
  });

  it('dictating, the mic is the Send arrow, with Stop dictating left of it, unlike the answer Stop', async () => {
    const onStopDictating = jest.fn();
    const onMicIn = jest.fn();
    await render(
      composer({
        micOn: true,
        dictating: true,
        answering: true,
        value: 'so far',
        onStopDictating,
        onMicIn,
      }),
    );
    expect(screen.queryByLabelText('Talk')).toBeNull();
    expect(screen.getAllByLabelText('Send')).toHaveLength(1);
    const style = (label: string) =>
      StyleSheet.flatten(screen.getByLabelText(label).props.style as ViewStyle) ?? {};
    expect(style('Send').backgroundColor).toBe(LIGHT.accent);
    // The two stops look different: the answer's is outlined, dictation's is filled.
    expect(style('Stop').borderWidth).toBe(2);
    expect(style('Stop dictating').borderWidth).toBeUndefined();
    expect(style('Stop dictating').backgroundColor).toBe(LIGHT.field);
    for (const label of ['Stop', 'Stop dictating', 'Send']) {
      expect(target(label).width).toBeGreaterThanOrEqual(TOUCH_MIN);
      expect(target(label).hitSlop).toBe(0);
    }
    // In order: Stop, Stop dictating, then the Send arrow on the right.
    const drawn = JSON.stringify(screen.toJSON());
    expect(drawn.indexOf('"Stop"')).toBeLessThan(drawn.indexOf('"Stop dictating"'));
    expect(drawn.indexOf('"Stop dictating"')).toBeLessThan(drawn.indexOf('"Send"'));
    await fireEvent.press(screen.getByLabelText('Stop dictating'));
    expect(onStopDictating).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByLabelText('Send'), 'pressIn', {
      nativeEvent: { pageX: 5, pageY: 7 },
    });
    expect(onMicIn).toHaveBeenCalledWith({ x: 5, y: 7 });
  });

  it('a long press on Send does nothing special: only a plain press sends', async () => {
    const onSend = jest.fn();
    await render(composer({ value: 'hello', answering: true, onSend }));
    await fireEvent(screen.getByLabelText('Send'), 'longPress');
    expect(onSend).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('after Stop, its place stays a moment, greyed, so more taps never open the file picker', async () => {
    jest.useFakeTimers();
    const onStop = jest.fn();
    const onAttach = jest.fn();
    const r = await render(composer({ answering: true, onStop, onAttach }));
    await fireEvent.press(screen.getByLabelText('Stop'));
    expect(onStop).toHaveBeenCalledTimes(1);
    await r.rerender(composer({ answering: false, onStop, onAttach }));
    const stop = screen.getByLabelText('Stop');
    expect(stop.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(stop);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onAttach).not.toHaveBeenCalled();
    // A run of fast taps keeps it there however long it lasts; it goes once they stop (vc16).
    for (let i = 0; i < 5; i++) {
      await act(async () => jest.advanceTimersByTime(STOP_LINGER_MS - 100));
      await fireEvent.press(screen.getByLabelText('Stop'));
    }
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onAttach).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(STOP_LINGER_MS + 10));
    expect(screen.queryByLabelText('Stop')).toBeNull();
    // The next answer has a live Stop again.
    await r.rerender(composer({ answering: true, onStop, onAttach }));
    expect(screen.getByLabelText('Stop').props.accessibilityState).toMatchObject({
      disabled: false,
    });
    jest.useRealTimers();
  });
});

describe('tap-to-talk does not end by itself', () => {
  it('only a long safety limit stops a tapped mic; the voice entry points keep their short one', () => {
    expect(DICTATION_MAX_MS).toBeGreaterThanOrEqual(10 * 60_000);
    expect(MIC_TAP_MAX_MS).toBeGreaterThanOrEqual(2 * 60_000);
    expect(HANDS_FREE_MAX_MS).toBeLessThan(MIC_TAP_MAX_MS);
  });
});

describe('"Stop listening by itself when I pause"', () => {
  it('is a setting, off by default, with the same words on the screen as in the registry', () => {
    expect(DEFAULTS.micStopsOnPause).toBe(false);
    const d = settingById('mic_stops_on_pause');
    expect(d?.name).toBe('Stop listening by itself when I pause');
    expect(st('mic_stops_on_pause')).toEqual({
      label: d?.name,
      hint: expect.stringMatching(/^After you tap the mic, .*\.$/),
      settingId: 'mic_stops_on_pause',
    });
  });

  it('ends after a clear pause once words were heard, later when nothing was', () => {
    const startedAt = 1_000_000;
    const at = (ms: number, lastWordAt: number | null) =>
      pausedLongEnough({ startedAt, lastWordAt, now: startedAt + ms });
    expect(at(SILENT_STOP_MS - 1, null)).toBe(false);
    expect(at(SILENT_STOP_MS, null)).toBe(true);
    expect(at(20_000, startedAt + 20_000 - PAUSE_STOP_MS + 1)).toBe(false);
    expect(at(20_000, startedAt + 20_000 - PAUSE_STOP_MS)).toBe(true);
  });
});

describe("Listen's first-use notice", () => {
  const base = { wakePhrase: 'hey sidekick', recordConversations: true, instructionsOnly: false };

  it('says what Listen keeps, where, and how to ask with it on', () => {
    const text = listenIntroText(base);
    expect(text).toContain('Memory');
    expect(text).toContain('“Hey Sidekick”');
    expect(text).toContain('not answered');
  });

  it('follows the Listen settings', () => {
    expect(listenIntroText({ ...base, instructionsOnly: true })).toContain('nothing else');
    expect(listenIntroText({ ...base, recordConversations: false })).toContain('not kept');
    expect(listenIntroText({ ...base, wakePhrase: 'ok buddy' })).toContain('“Ok Buddy”');
  });

  it('is due once', () => {
    const store = new Map<string, string | null>();
    const kv = {
      kvGet: (k: string) => store.get(k) ?? null,
      kvSet: (k: string, v: string | null) => void store.set(k, v),
    };
    expect(takeListenIntro(kv)).toBe(true);
    expect(takeListenIntro(kv)).toBe(false);
  });
});

describe('answer bubbles carry their words', () => {
  it('plain text of a formatted answer: marks out, one block per line', () => {
    expect(
      plainText(
        '**Steps**\n\n1. Open *Settings*\n2. Tap `Listen`\n\n| A | B |\n|---|---|\n| 1 | 2 |',
      ),
    ).toBe('Steps\n1. Open Settings\n2. Tap Listen\nA, B\n1, 2');
  });

  it('every answer bubble has its text as its accessible name, however it is drawn', async () => {
    const texts = [
      'I can answer questions, set reminders ("tell me when you see my bus") and translate. More with Listen in Settings.',
      '- one\n- two',
      'See [the page](https://example.org) for more.',
    ];
    for (const text of texts) {
      const view = await render(
        <MessageBubble m={{ id: 'a1', role: 'assistant', text, at: 1 }} theme={LIGHT} />,
      );
      expect(screen.getByLabelText(plainText(text))).toBeTruthy();
      await view.unmount();
    }
    await render(
      <MessageBubble m={{ id: 'u1', role: 'user', text: 'hello', at: 1 }} theme={LIGHT} />,
    );
    expect(screen.getByLabelText('hello')).toBeTruthy();
  });
});

describe('photos to the gallery', () => {
  it('is a setting, off unless switched on, that needs Approve to switch on by voice', () => {
    expect(DEFAULTS.savePhotosToGallery).toBe(false);
    const d = settingById('save_photos_to_gallery');
    expect(d?.type).toBe('boolean');
    expect(d?.riskOf?.(true, false)).toBe('critical');
    expect(d?.riskOf?.(false, true)).toBe('normal');
  });
});
