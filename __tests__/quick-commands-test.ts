import { MAX_RATE, MIN_RATE, nextRate, rateReply } from '../src/engine/quick-commands-logic';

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
