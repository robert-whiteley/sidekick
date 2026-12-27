import { answerGiven, forgetLastAnswer, noteCutAnswer } from '../src/engine/last-answer';
import { runParsedCommand, trackAnswer } from '../src/engine/quick-commands';
import { MAX_RATE, MIN_RATE, nextRate, rateReply } from '../src/engine/quick-commands-logic';

jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { addListener: () => ({ remove: () => {} }), kvGet: () => null, kvSet: () => {} },
}));

describe('speech speed', () => {
  it('steps and clamps', () => {
    expect(nextRate(1, 'faster')).toBe(1.15);
    expect(nextRate(1, 'slower')).toBe(0.85);
    expect(nextRate(0.55, 'slower')).toBe(MIN_RATE);
    expect(nextRate(1.6, 'normal')).toBe(1);
    expect(rateReply(1)).toMatch(/normal/);
    expect(rateReply(1.15)).toBe('OK, speaking at 115% speed.');
    expect(rateReply(MAX_RATE)).toMatch(/fastest/);
  });
});

describe('the last answer again, after one was talked over', () => {
  beforeEach(() => {
    forgetLastAnswer();
    trackAnswer(() => {})('The newest answer.');
  });
  it('is the one cut off, then the newest', async () => {
    noteCutAnswer('The answer that was cut off.');
    answerGiven();
    expect(await runParsedCommand({ type: 'repeat' }, 'q', null)).toBe(
      'The answer that was cut off.',
    );
    expect(await runParsedCommand({ type: 'repeat' }, 'q', null)).toBe('The newest answer.');
  });
  it('is the newest once the chat has gone on, or in a new chat', async () => {
    noteCutAnswer('The answer that was cut off.');
    answerGiven();
    answerGiven();
    expect(await runParsedCommand({ type: 'repeat' }, 'q', null)).toBe('The newest answer.');
    noteCutAnswer('The answer that was cut off.');
    forgetLastAnswer();
    expect(await runParsedCommand({ type: 'repeat' }, 'q', null)).toBe('The newest answer.');
  });
});
