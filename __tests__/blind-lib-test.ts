import { joinParts, roundClock, simulatedReply, standInParked } from '../bench/llm/blind-lib';

const FALLBACK = new Date(2026, 10, 28, 10, 0);

describe('the blind runner (bench/llm/blind.ts)', () => {
  test('its clock is the day the round is named for, at ten', () => {
    expect(roundClock('2027-03-05', FALLBACK)).toEqual(new Date(2027, 2, 5, 10, 0));
    expect(roundClock('2027-03-05-2', FALLBACK)).toEqual(new Date(2027, 2, 5, 10, 0));
  });

  test('another name, or a day that does not exist, keeps the fixed clock', () => {
    expect(roundClock('sample', FALLBACK)).toBe(FALLBACK);
    expect(roundClock('2027-02-31', FALLBACK)).toBe(FALLBACK);
  });

  test('a tool the bench does not run is said so, never a bare acknowledgement', () => {
    const said = simulatedReply('alarm');
    expect(said).toMatch(/^\(simulated: alarm /);
    expect(said).not.toMatch(/^Done\.?$/);
  });
});

describe('where the car is, on the runner’s fresh phone', () => {
  test('nothing was told or marked: the rows the app answers from, for that question only', () => {
    expect(standInParked('location', { question: 'parked' })).toMatch(
      /^Where my car is: nothing on this phone says\./,
    );
    expect(standInParked('location', { question: 'now' })).toBeNull();
    expect(standInParked('navigate', { question: 'parked' })).toBeNull();
    expect(standInParked('location', undefined)).toBeNull();
  });
});

describe('a request that held several things', () => {
  const parts = [
    { route: 'do:timer', reply: simulatedReply('timer'), simulated: true },
    { route: 'answer', reply: 'It is Monday.' },
    { route: 'do:message', reply: simulatedReply('message'), simulated: true },
  ];

  test('each part keeps its own route and reply, none dropped', () => {
    const j = joinParts(parts);
    expect(j.route).toBe('several: do:timer, answer, do:message');
    expect(j.reply.split('\n')).toHaveLength(3);
    expect(j.reply).toContain('It is Monday.');
    expect(j.simulated).toBe(true);
  });

  test('what later turns see holds the words said and a plain Done for a tool not run', () => {
    expect(joinParts(parts).text).toBe('Done.\nIt is Monday.\nDone.');
    expect(joinParts([parts[1]]).simulated).toBe(false);
  });
});
