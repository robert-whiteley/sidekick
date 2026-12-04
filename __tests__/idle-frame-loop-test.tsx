/**
 * Idle in front, the app should ask for no frames: the only endless animation in the app is the
 * reply's pulsing dot (ReplyState.tsx, a native-driver Animated.loop), and it runs only while an
 * answer is being written. These tests pin that down: the loop is never started when nothing is
 * being answered, and it is stopped once the answer is over or the dot goes.
 */
import { act, render } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';

import { chatTail } from '@/features/ask/chat-bridge';
import type { ChatMessage } from '@/features/ask/chat-logic';
import { ReplyProgress } from '@/features/ask/ReplyState';
import { LIGHT } from '@/features/ask/theme';

const user = (text: string): ChatMessage => ({ id: `u${text}`, role: 'user', text, at: 1 });
const reply = (text: string, pending = false): ChatMessage => ({
  id: `a${text}`,
  role: 'assistant',
  text,
  at: 2,
  pending,
});

let start: jest.Mock;
let stop: jest.Mock;
let loop: jest.SpyInstance;

beforeEach(() => {
  start = jest.fn();
  stop = jest.fn();
  loop = jest
    .spyOn(Animated, 'loop')
    .mockImplementation(() => ({ start, stop, reset: jest.fn() }) as Animated.CompositeAnimation);
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

afterEach(() => jest.restoreAllMocks());

/** Lets the reduce-motion check settle (the loop starts after it). */
const settle = () => act(async () => {});

test('nothing being answered: the dot is still and no loop is started', async () => {
  await render(<ReplyProgress line="Thinking…" theme={LIGHT} still />);
  await settle();
  expect(loop).not.toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
});

test('an answer being written: the dot pulses, and stops when the answer is over', async () => {
  const view = await render(<ReplyProgress line="Thinking…" theme={LIGHT} />);
  await settle();
  expect(start).toHaveBeenCalledTimes(1);
  await view.rerender(<ReplyProgress line="Thinking…" theme={LIGHT} still />);
  await settle();
  expect(stop).toHaveBeenCalledTimes(1);
  // Still now: no new loop.
  expect(start).toHaveBeenCalledTimes(1);
});

test('the dot going away stops its loop', async () => {
  const view = await render(<ReplyProgress line="Thinking…" theme={LIGHT} />);
  await settle();
  expect(start).toHaveBeenCalledTimes(1);
  await view.unmount();
  expect(stop).toHaveBeenCalledTimes(1);
});

test('reduced motion: never pulses', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await render(<ReplyProgress line="Thinking…" theme={LIGHT} />);
  await settle();
  expect(start).not.toHaveBeenCalled();
});

test('gone before the reduce-motion check answers: no loop is left running', async () => {
  let answer: (reduce: boolean) => void = () => {};
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockReturnValue(new Promise<boolean>((res) => (answer = res)));
  const view = await render(<ReplyProgress line="Thinking…" theme={LIGHT} />);
  await view.unmount();
  answer(false);
  await settle();
  expect(start).not.toHaveBeenCalled();
});

test('the docked bar’s tail has no progress while nothing is being answered', () => {
  // Idle (the chat screen publishes no progress): the bar's dot stays still.
  expect(chatTail([user('one'), reply('', true)]).progress).toBeUndefined();
  expect(chatTail([user('one'), reply('', true)], undefined, 0).progress).toBeUndefined();
  // Answered: no progress either, whatever the line was.
  expect(chatTail([user('one'), reply('done')], 'Thinking…').progress).toBeUndefined();
  expect(chatTail([]).progress).toBeUndefined();
  // Being written: the line shows and the dot pulses.
  expect(chatTail([user('one'), reply('', true)], 'Thinking…').progress).toBe('Thinking…');
});
