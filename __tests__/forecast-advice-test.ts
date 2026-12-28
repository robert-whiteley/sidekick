/**
 * Advice that depends on the weather to come is written from the forecast (fix/advice-weather):
 * which plain answers are asked about it (decide.ts), the time a request names in any language,
 * the day the weather tool is given, and the rows the answer is written from. The model is faked
 * by system prompt; every message is made up.
 */
import { CARE_CHECK_SYSTEM, FORECAST_SYSTEM, NEED_SYSTEM } from '@/engine/care-logic';
import { ASKED_SYSTEM } from '@/engine/decide-logic';
import { forecastRows, NOT_CHECKED } from '@/engine/forecast-advice';
import { dayNamed } from '@/engine/fill-call';
import { PendingRequests } from '@/engine/pending-request';
import { namesDayAhead, onlyTime } from '@/memory/moment-words';

let mockWords: Record<string, string> = {};
let mockSystems: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: unknown, _o: unknown, opts?: { system?: string }) => {
    const s = opts?.system ?? '';
    mockSystems.push(s);
    // What the message tells Sidekick to do (act-logic.ts), before an answer in words: nothing.
    if (s.includes('A: it tells the assistant to forget')) return { text: 'N' };
    const key = Object.keys(mockWords).find((k) => k !== 'sorter' && s === k);
    return { text: key ? mockWords[key] : mockWords.sorter };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');
const needs = () => mockSystems.filter((s) => s === NEED_SYSTEM).length;
const ask = (look: string, need: string, q: string, sorter = 'answer', opts = {}) => {
  mockSystems = [];
  mockWords = { sorter, [CARE_CHECK_SYSTEM]: look, [NEED_SYSTEM]: need };
  return decideRequest(q, opts);
};
const TO_FORECAST = { kind: 'do', tool: 'weather', needed: true, advice: true };

describe('which answers are asked whether they depend on the forecast', () => {
  it('a plain answer that names a day ahead, read as a problem or the person’s own life', async () => {
    for (const look of ['E', 'F']) {
      const r = await ask(look, 'A', 'Was koche ich morgen draußen?');
      expect(r.decision).toEqual(TO_FORECAST);
      expect(r.reply).toMatch(/> day ahead: weather$/);
      expect(needs()).toBe(1);
    }
  });

  it('the look’s own forecast letter is advice too, asked once', async () => {
    const r = await ask('W', 'A', 'Hut oder Mütze morgen?');
    expect(r.decision).toEqual(TO_FORECAST);
    expect(needs()).toBe(1);
  });

  it('not where the look read nothing: no pass more on a plain answer', async () => {
    expect((await ask('B', 'A', 'Name three songs for Friday')).decision.kind).toBe('answer');
    expect(needs()).toBe(0);
  });

  it('no time named: not asked, so no pass more on ordinary answers', async () => {
    const r = await ask('E', 'A', 'Which hat goes with a green scarf?');
    expect(r.decision.kind).toBe('answer');
    expect(needs()).toBe(0);
  });

  it('a no keeps the answer and its note', async () => {
    const r = await ask('E', 'E', 'What do I bake on Friday?');
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(needs()).toBe(1);
  });

  it('a person who may be at risk, a danger or a kept fact never goes to the forecast', async () => {
    for (const look of ['A', 'D', 'G']) {
      const r = await ask(look, 'A', 'I will be gone by Friday');
      expect(r.decision).not.toMatchObject({ kind: 'do' });
      expect(needs()).toBe(0);
    }
    expect((await ask('F', 'A', 'What did I plan for Friday?', 'memory')).decision.kind).toBe(
      'answer',
    );
  });

  it('nor a question about a photo or a file', async () => {
    const q = 'Does this suit Friday?';
    expect((await ask('E', 'A', q, 'answer', { photo: true })).decision.kind).toBe('answer');
    expect((await ask('E', 'A', q, 'answer', { file: true })).decision.kind).toBe('answer');
  });
});

describe('the time a request names', () => {
  // A Tuesday.
  const now = new Date(2026, 11, 22, 10);
  it('a day from today on, or a part of the day, in any language', () => {
    for (const q of ['on Friday?', 'morgen im Park', 'dimanche au lac', '明日は', 'this afternoon'])
      expect(namesDayAhead(q, now)).toBe(true);
    for (const q of ['which coat is warmer', 'yesterday was wet', 'quel manteau choisir'])
      expect(namesDayAhead(q, now)).toBe(false);
  });

  it('is written as the weather tool takes it', () => {
    expect(dayNamed('Is zondag goed?', now)).toBe('Sunday');
    expect(dayNamed('demain au marché', now)).toBe('tomorrow');
    expect(dayNamed('oggi al parco', now)).toBe('today');
    expect(dayNamed('which coat is warmer', now)).toBeNull();
  });
});

it('the rows hold the forecast and how the advice is written from it', () => {
  const rows = forecastRows('Tomorrow in Hexham, GB: around 6°C.');
  expect(rows).toContain('Tomorrow in Hexham, GB: around 6°C.');
  expect(rows).toMatch(/First your advice/);
  expect(NOT_CHECKED).toMatch(/haven't checked the forecast/);
});

it('a day or a part of the day alone is no place, in any language', () => {
  for (const w of ['zondag', 'Samstag', 'domani', '明日']) expect(onlyTime(w)).toBe(true);
  for (const w of ['', 'Hexham', 'Sunderland', 'Sonnberg', 'Monday Bay'])
    expect(onlyTime(w)).toBe(false);
});

describe('a question for the forecast sent to a web lookup, with Online on', () => {
  const at = async (look: string, need: string, forecast: string, q: string) => {
    mockSystems = [];
    mockWords = { sorter: 'lookup', [ASKED_SYSTEM]: 'A', [CARE_CHECK_SYSTEM]: look, [NEED_SYSTEM]: need, [FORECAST_SYSTEM]: forecast }; // prettier-ignore
    return (await decideRequest(q, {})).decision;
  };
  it('goes to the forecast when both narrow questions agree', async () => {
    expect(await at('W', 'A', 'A', 'Does the cliff walk suit Friday?')).toEqual(TO_FORECAST);
    expect(await at('E', 'A', 'A', 'Do the pots need a drink on Friday?')).toEqual(TO_FORECAST);
  });
  it('stays a lookup when one does not, or the look read nothing of it', async () => {
    expect((await at('W', 'E', 'A', 'Is the lido open Friday?')).kind).toBe('lookup');
    expect((await at('W', 'A', 'B', 'Is the lido open Friday?')).kind).toBe('lookup');
    expect((await at('B', 'A', 'A', 'Who plays on Friday?')).kind).toBe('lookup');
    expect(needs()).toBe(0);
  });
});

it('a request kept until Online is on stays a request for advice, for that request only', () => {
  const p = new PendingRequests();
  p.onRun(() => {});
  p.remember('hat tomorrow?', 'online_lookup', 0, "what's the weather tomorrow", true);
  p.settingOn('online_lookup', 1);
  expect(p.adviceFor('something else')).toBe(false);
  expect(p.adviceFor('hat tomorrow?')).toBe(true);
  expect(p.routedFor('hat tomorrow?', 2)).toBe("what's the weather tomorrow");
  expect(p.adviceFor('hat tomorrow?')).toBe(false);
  p.remember('rain tomorrow?', 'online_lookup', 3, "what's the weather tomorrow");
  p.settingOn('online_lookup', 4);
  expect(p.adviceFor('rain tomorrow?')).toBe(false);
});
