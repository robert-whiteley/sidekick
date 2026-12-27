/**
 * Days in a place to be planned are answered in words, a way to travel or a booking keeps its
 * links; and the phone's storage is read with what the app has downloaded (27 Dec, emulator).
 */
import { ACT_SYSTEM as mockAct } from '@/engine/act-logic';
import { gateFor, riskOf } from '@/engine/approval-logic';
import { CHECK_PROMPTS, decideRequest } from '@/engine/decide';
import { DAYS_SYSTEM, daysPrompt, parseDaysWanted } from '@/engine/decide-logic';
import { buildInventory, downloadsRows, type Readings } from '@/engine/inventory-logic';
import { MODEL_FILES, PICTURE_FILES } from '@/engine/models';
import { settledStoragePart, STORAGE_PART_SYSTEM } from '@/engine/storage-part-logic';
import { runTool } from '@/engine/tools';
import { toolByName } from '@/engine/tools-logic';
import { isOn } from '@/integrations/prefs';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('@/engine/approvals', () => ({ gateTool: async () => ({ ok: true, request: null }) }));
jest.mock('@/engine/actions', () => ({}));
jest.mock('@/engine/interpreter', () => ({}));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@/memory/activity', () => ({}));
jest.mock('@/engine/location', () => ({}));
jest.mock('@/integrations/extras', () => ({
  runExtra: async () => ({ kind: 'reply', text: 'one line' }),
}));
const mock = { sorter: 'trip', days: 'A', reply: 'B' };
const mockSeen: { kind: string; prompt: string }[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (prompt: string, ...a: unknown[]) => {
    const system = (a[2] as { system?: string } | undefined)?.system ?? '';
    const said = (kind: string, text: string) => {
      mockSeen.push({ kind, prompt });
      return { text };
    };
    if (system.includes('what a request about travel asks for')) return said('days', mock.days);
    if (system.startsWith('You check the choice')) return said('asked', 'A');
    // Whether it tells Sidekick to do something.
    if (system === mockAct) return said('act', 'N');
    if (system.startsWith('You read one message')) return said('look', 'B');
    if (system.startsWith('You sort requests')) return said('sorter', mock.sorter);
    return said('reply', mock.reply);
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
const mockStorage = jest.fn<Promise<string | undefined>, []>();
jest.mock('@/engine/app-status', () => ({ downloadsData: () => mockStorage() }));
jest.mock('@/integrations/prefs', () => ({
  ...jest.requireActual('@/integrations/prefs'),
  isOn: jest.fn(() => true),
}));

const kinds = () => mockSeen.map((x) => x.kind);
beforeEach(() => {
  mockSeen.length = 0;
  mockStorage.mockReset();
  Object.assign(mock, { sorter: 'trip', days: 'A', reply: 'B' });
  jest.mocked(isOn).mockReturnValue(true);
});

describe('a request sorted to trip', () => {
  it('is answered in words when days are to be planned, with the look a plain answer gets', async () => {
    mock.days = 'B';
    const r = await decideRequest('fill three days in Riga for me', {});
    expect(r.decision.kind).toBe('answer');
    expect(kinds()).toEqual(['sorter', 'days', 'look', 'act']);
  });

  it('keeps the links for travel, once the usual check agrees', async () => {
    const r = await decideRequest('get me to Riga', {});
    expect(r.decision).toMatchObject({ kind: 'do', tool: 'trip' });
    // The look last: every shown result is read for a person at risk.
    expect(kinds()).toEqual(['sorter', 'days', 'asked', 'look']);
  });

  it('leaves an unclear letter to the usual check', async () => {
    mock.days = 'C';
    const r = await decideRequest('something with Riga', {});
    expect(r.decision).toMatchObject({ kind: 'do', tool: 'trip' });
    expect(kinds()).toContain('asked');
  });

  it('reads a reply with the exchange before it, and asks no other pick', async () => {
    Object.assign(mock, { days: 'B', reply: 'A' });
    const previous = { q: 'Is Riga nice in May?', a: 'Yes, mild and green.' };
    await decideRequest('then plan it', { previous });
    expect(mockSeen.find((x) => x.kind === 'days')?.prompt).toContain('Is Riga nice in May?');
    mockSeen.length = 0;
    mock.sorter = 'links';
    await decideRequest('a hotel in Riga', {});
    expect(kinds()).not.toContain('days');
  });

  it('reads one clear letter, and its prompt is read ahead', () => {
    expect([' B.', 'A', 'C', 'Because', ''].map(parseDaysWanted)).toEqual([
      true,
      false,
      null,
      null,
      null,
    ]);
    expect(CHECK_PROMPTS).toContain(DAYS_SYSTEM);
    expect(DAYS_SYSTEM.length).toBeLessThan(1200);
    expect(daysPrompt('x'.repeat(5000)).length).toBeLessThan(450);
  });
});

describe('the app’s downloads with the phone’s space', () => {
  const readings = (over: Partial<Readings> = {}): Readings => ({
    os: 'android',
    has: (f) => !Object.values(PICTURE_FILES).includes(f),
    chat: { label: 'Chat model', version: 'x', files: [MODEL_FILES.gemmaGeneric], loaded: true, others: [] }, // prettier-ignore
    speechToText: MODEL_FILES.speechToText,
    languages: [],
    free: 12e9,
    total: 128e9,
    reserve: 4e9,
    usage: [],
    ...over,
  });

  it('comes with what is downloaded, largest first, and its size together', () => {
    const rows = downloadsRows(buildInventory(readings()));
    expect(rows).toContain('Free on the phone: 12.0 GB of 128.0 GB');
    expect(rows).toMatch(
      /Downloaded by Sidekick: Chat model [\d.]+ GB, [\s\S]*together: [\d.]+ GB/,
    );
    expect(rows).not.toContain('picture making');
  });

  it('says what is missing or could not be read', () => {
    const rows = downloadsRows(buildInventory(readings({ has: () => false, total: 0 })));
    expect(rows).toContain('nothing yet');
    expect(rows).toContain('could not be read');
  });

  it('is a part of its own, the space alone staying one line with nothing of the downloads', async () => {
    const spec = toolByName('phone_info')!;
    expect(spec.args.what.values).toEqual(expect.arrayContaining(['storage', 'downloads']));
    expect(gateFor(riskOf('phone_info', { what: 'downloads' }), {} as never)).toEqual(
      gateFor(riskOf('phone_info', { what: 'storage' }), {} as never),
    );
    const r = await runTool('phone_info', { what: 'storage' }, 'how full is it?', {} as never);
    expect(r).toMatchObject({ kind: 'plan', plan: { text: 'one line' } });
    expect(mockStorage).not.toHaveBeenCalled();
  });

  it('is taken for storage when the letter says the downloads are asked about', async () => {
    const seen: string[] = [];
    const part = (reply: string, args: Record<string, unknown>) =>
      settledStoragePart('and the downloads?', args, async (_p, system) => {
        seen.push(system);
        return reply;
      });
    expect(await part('B', { what: 'storage' })).toEqual({ what: 'downloads' });
    expect(await part('A', { what: 'storage' })).toEqual({ what: 'storage' });
    expect(await part('Both', { what: 'storage' })).toEqual({ what: 'storage' });
    expect(seen).toEqual(Array(3).fill(STORAGE_PART_SYSTEM));
    // Any other part of the phone's state is asked nothing.
    expect(await part('B', { what: 'battery' })).toEqual({ what: 'battery' });
    expect(seen).toHaveLength(3);
    expect(CHECK_PROMPTS).toContain(STORAGE_PART_SYSTEM);
  });

  it('is answered from those rows; not readable or switched off, by the one-line reply', async () => {
    const run = () => runTool('phone_info', { what: 'downloads' }, 'how full is it?', {} as never);
    mockStorage.mockResolvedValue('ROWS');
    expect(await run()).toEqual({ kind: 'answer', data: 'ROWS', own: true });
    mockStorage.mockResolvedValue(undefined);
    expect(await run()).toMatchObject({ kind: 'plan', plan: { kind: 'reply' } });
    mockStorage.mockClear();
    jest.mocked(isOn).mockReturnValue(false);
    expect(await run()).toMatchObject({ kind: 'plan', plan: { kind: 'reply' } });
    expect(mockStorage).not.toHaveBeenCalled();
  });
});
