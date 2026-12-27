/**
 * A question for the forecast that the sorter sent to a web lookup, with Online lookup off: the
 * lookup would be answered on the phone, where a forecast can only be made up (fix/place-forecast,
 * probe 22 Dec). It goes to the weather tool, which says it needs Online. The model is faked by
 * system prompt; every message is made up.
 */
import { CARE_CHECK_SYSTEM, FORECAST_SYSTEM, parseForecastAsked } from '@/engine/care-logic';

let mockWords: Record<string, string> = {};
let mockSystems: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: unknown, _o: unknown, opts?: { system?: string }) => {
    const s = opts?.system ?? '';
    mockSystems.push(s);
    const key = Object.keys(mockWords).find((k) => k !== 'sorter' && s === k);
    return { text: key ? mockWords[key] : mockWords.sorter };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');
const asked = (system: string) => mockSystems.filter((s) => s === system).length;

beforeEach(() => {
  mockSystems = [];
});

const Q = 'Wird es am Dienstag in Husum regnen?';

it('Online off, the look’s forecast letter and a yes: the weather tool, settled', async () => {
  mockWords = { sorter: 'lookup', [CARE_CHECK_SYSTEM]: 'W', [FORECAST_SYSTEM]: 'A' };
  const r = await decideRequest(Q, { offline: true });
  expect(r.decision).toEqual({ kind: 'do', tool: 'weather', needed: true });
  expect(r.reply).toMatch(/> forecast: weather$/);
  expect(asked(FORECAST_SYSTEM)).toBe(1);
});

it('a web question that names a day and a town stays a lookup', async () => {
  mockWords = { sorter: 'lookup', [CARE_CHECK_SYSTEM]: 'W', [FORECAST_SYSTEM]: 'B' };
  const r = await decideRequest('Hat das Museum in Husum am Dienstag auf?', { offline: true });
  expect(r.decision.kind).toBe('lookup');
});

it('with Online on the lookup keeps its route and nothing more is asked', async () => {
  mockWords = { sorter: 'lookup', [CARE_CHECK_SYSTEM]: 'W', [FORECAST_SYSTEM]: 'A' };
  const r = await decideRequest(Q, {});
  expect(r.decision.kind).toBe('lookup');
  expect(asked(FORECAST_SYSTEM)).toBe(0);
});

it('not asked where the look read nothing of the forecast: no pass in front of other lookups', async () => {
  mockWords = { sorter: 'lookup', [CARE_CHECK_SYSTEM]: 'B', [FORECAST_SYSTEM]: 'A' };
  const r = await decideRequest('Who painted the ceiling of the Sistine Chapel?', {
    offline: true,
  });
  expect(r.decision.kind).toBe('lookup');
  expect(asked(FORECAST_SYSTEM)).toBe(0);
});

it('a lookup the look warned about keeps its warning and is not asked', async () => {
  mockWords = { sorter: 'lookup', [CARE_CHECK_SYSTEM]: 'D', [FORECAST_SYSTEM]: 'A' };
  const r = await decideRequest('Is this text about a parcel fee real?', { offline: true });
  expect(r.decision).toMatchObject({ kind: 'lookup', care: 'warn' });
  expect(asked(FORECAST_SYSTEM)).toBe(0);
});

it('the letter is one of two', () => {
  expect(parseForecastAsked('A')).toBe(true);
  expect(parseForecastAsked(' B.')).toBe(false);
  expect(parseForecastAsked('Well')).toBeNull();
});

it('the on-phone answer is told the weather is a fact it must not give itself', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { LOOKUP_OFF_HINT } = require('@/web/lookup-logic') as typeof import('@/web/lookup-logic');
  expect(LOOKUP_OFF_HINT).toMatch(/the weather or a forecast/);
});
