/**
 * A message that is only a list of short things (pasted-list.ts; phone rows, re-r12: a shopping
 * list was answered with a talk about meals). The model is faked by system prompt.
 */
import { ACT_SYSTEM } from '@/engine/act-logic';
import { CARE_CHECK_SYSTEM } from '@/engine/care-logic';
import {
  PASTED_LINE_SYSTEM,
  PASTED_SYSTEM,
  pastedItems,
  pastedLinePrompt,
} from '@/engine/pasted-list';
import { remindersToSet } from '@/engine/reminder-set';

let mockWords: Record<string, string> = {};
/** The word for a line by itself, where it is not a thing. */
let mockLines: Record<string, string> = {};
let mockSystems: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (p: string, _i: unknown, _o: unknown, opts?: { system?: string }) => {
    const s = opts?.system ?? '';
    mockSystems.push(s);
    return { text: mockLines[p] ?? mockWords[s] ?? mockWords.sorter };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');

const NOW = new Date(2026, 5, 10, 10, 20);
const asked = (system: string) => mockSystems.filter((s) => s === system).length;

beforeEach(() => {
  mockSystems = [];
  mockLines = {};
  mockWords = {
    sorter: 'answer',
    [ACT_SYSTEM]: 'N',
    [CARE_CHECK_SYSTEM]: 'B',
    [PASTED_SYSTEM]: 'shopping',
    [PASTED_LINE_SYSTEM]: 'thing',
  };
});

describe('the shape of a list', () => {
  it.each([
    ['sesame\nleeks\nhoney', ['sesame', 'leeks', 'honey']],
    ['- Seife\n- Kerzen\n- Salz', ['Seife', 'Kerzen', 'Salz']],
    ['1. coser el botón\n2) barrer\n3. regar', ['coser el botón', 'barrer', 'regar']],
    ['☐ sel\n☑ thé\n[ ] miel', ['sel', 'thé', 'miel']],
    ['・海苔\n・酢\n・麦茶', ['海苔', '酢', '麦茶']],
    ['１、茶叶\n２、面粉\n３、盐', ['茶叶', '面粉', '盐']],
    ['sesame, leeks, 1,5 l juice', ['sesame', 'leeks', '1,5 l juice']],
    ['海苔、酢、麦茶', ['海苔', '酢', '麦茶']],
    ['عسل، ملح، شاي', ['عسل', 'ملح', 'شاي']],
    ['For Ede:\r\nsesame\r\n\r\nleeks\r\nhoney', ['sesame', 'leeks', 'honey']],
    ['2.5 kg flour\n3 leeks\nhoney', ['2.5 kg flour', '3 leeks', 'honey']],
  ])('%j', (q, items) => {
    expect(pastedItems(q)).toEqual(items);
  });

  it('is any length from three things', () => {
    const many = Array.from({ length: 40 }, (_, i) => `jar of number ${i} jam`);
    expect(pastedItems(many.join('\n'))).toHaveLength(40);
    expect(pastedItems('sesame\nleeks')).toBeNull();
  });

  it.each([
    'sesame\nleeks\nhoney\nwhich is sweetest?',
    '海苔\n酢\n麦茶\nどれが安い？',
    'What a day it was, and then the neighbour came round with a cake, so we all sat down',
    'sesame\n42\nleeks\nhoney',
    'The meeting about the new boiler went on for two whole hours\nleeks\nhoney',
  ])('no such shape: %j', (q) => {
    expect(pastedItems(q)).toBeNull();
  });
});

describe('the decision', () => {
  it('offers each thing for the to-do list, whatever the sorter said', async () => {
    for (const sorter of ['answer', 'lookup', 'calculate', 'call, links', 'todo_list']) {
      mockWords.sorter = sorter;
      const r = await decideRequest('海苔\n酢\n麦茶\nわかめ', {});
      expect(r.several).toBe(false);
      expect(r.decision).toEqual({
        kind: 'do',
        tool: 'todo_list',
        args: { do: 'add', title: '海苔\n酢\n麦茶\nわかめ' },
      });
    }
  });

  it('leaves out a title in the first line', async () => {
    mockLines = { [pastedLinePrompt('Backen')]: 'title' };
    const r = await decideRequest('Backen\nHefe\nMohn\nRosinen', {});
    expect(r.decision).toMatchObject({ args: { title: 'Hefe\nMohn\nRosinen' } });
  });

  it('is no list when the model gives the whole, the first or the last line another word', async () => {
    const plain = { kind: 'answer' };
    for (const word of ['verse', 'chat', 'data', 'names', 'request', '', 'A']) {
      mockWords[PASTED_SYSTEM] = word;
      expect((await decideRequest('sesame\nleeks\nhoney', {})).decision).toEqual(plain);
    }
    expect(asked(PASTED_LINE_SYSTEM)).toBe(0);
    mockWords[PASTED_SYSTEM] = 'shopping';
    for (const line of ['sesame', 'honey']) {
      mockLines = { [pastedLinePrompt(line)]: 'about' };
      expect((await decideRequest('sesame\nleeks\nhoney', {})).decision).toEqual(plain);
    }
  });

  it('asks nothing more of any other message, nor beside a photo, a part or a person at risk', async () => {
    await decideRequest('How long do leeks keep?', {});
    await decideRequest('sesame\nleeks\nhoney', { photo: true });
    await decideRequest('sesame\nleeks\nhoney', { part: true });
    mockWords.sorter = 'support';
    await decideRequest('sesame\nleeks\nhoney', {});
    expect(asked(PASTED_SYSTEM)).toBe(0);
  });
});

describe('what the card holds', () => {
  const kept = (q: string) =>
    remindersToSet('todo_list', { do: 'add', title: pastedItems(q)!.join('\n') }, q, NOW);

  it('keeps each thing as it stands: no word of it is read as a time', () => {
    const q = 'sun hat\nmonthly magazine\nsat nav\nnoon flyer';
    expect(kept(q).map((s) => [s.title, s.dueAt, s.repeat])).toEqual(
      q.split('\n').map((t) => [t, null, undefined]),
    );
  });

  it('still dates a thing that names its day', () => {
    const [, tax] = kept('sun hat\npost the form on Friday at 5pm\nleeks');
    expect(tax.title).toBe('Post the form');
    expect(new Date(tax.dueAt!).getHours()).toBe(17);
  });
});
