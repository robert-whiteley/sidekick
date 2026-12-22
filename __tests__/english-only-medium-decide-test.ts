/**
 * docs/ENGLISH-ONLY-AUDIT.md M5 and M13, the decision's part (decide.ts): what the pick check's C
 * leads to for a chart asked of the picture maker and for a setting switched until a time, and
 * the one letter for a photo sent with a pick of the picture maker. The model is faked by system
 * prompt, each with its replies in turn; the requests are made up.
 */
import { ASKED_SYSTEM } from '@/engine/decide-logic';
import { PHOTO_PICK_SYSTEM } from '@/engine/photo-pick-logic';

let mockReplies: Record<string, string[]> = {};
let mockAsked: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: unknown, _o: unknown, opts?: { system?: string }) => {
    const s = opts?.system ?? '';
    const key = s in mockReplies ? s : 'other';
    mockAsked.push(key);
    const queue = mockReplies[key] ?? [];
    return { text: queue.length > 1 ? queue.shift()! : (queue[0] ?? '') };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');

const count = (key: string) => mockAsked.filter((k) => k === key).length;

beforeEach(() => {
  mockAsked = [];
});

describe('a chart of numbers asked of the picture maker', () => {
  it('the check’s C goes to the file tool, in any language, with no second check', async () => {
    for (const q of [
      'Plot these as bars: plums 8, pears 5, figs 2',
      'Zeichne ein Säulendiagramm: Pflaumen 8, Birnen 5, Feigen 2',
      '棒グラフにして：梅8、梨5、いちじく2',
    ]) {
      mockAsked = [];
      mockReplies = { other: ['make_picture'], [ASKED_SYSTEM]: ['C'] };
      const r = await decideRequest(q, {});
      expect([q, r.decision]).toEqual([q, { kind: 'do', tool: 'save_as' }]);
      expect(r.reply).toMatch(/make_picture > cannot > save_as/);
      expect(count(ASKED_SYSTEM)).toBe(1);
    }
  });

  it('a picture that is asked for stays a picture', async () => {
    mockReplies = { other: ['make_picture'], [ASKED_SYSTEM]: ['A'] };
    const r = await decideRequest('Zeichne mir einen Fuchs im Schnee', {});
    expect(r.decision).toEqual({ kind: 'do', tool: 'make_picture' });
  });
});

describe('a setting of the phone switched until a time, sent to a routine or a reminder', () => {
  it('English words already say it: the check’s C costs no further pass', async () => {
    mockReplies = { other: ['routine'], [ASKED_SYSTEM]: ['C'] };
    const r = await decideRequest('Switch the ringer off until 4pm', {});
    expect(r.decision).toMatchObject({ kind: 'do', tool: 'phone_setting' });
    expect(count(ASKED_SYSTEM)).toBe(1);
    // The sorter once (and the looks every request gets), never a second sort.
    const passes = mockAsked.length;
    mockAsked = [];
    mockReplies = { other: ['routine'], [ASKED_SYSTEM]: ['A'] };
    await decideRequest('Switch the ringer off until 4pm', {});
    expect(passes).toBeLessThanOrEqual(mockAsked.length);
  });

  it('another language: sorted once more without that tool, and the next pick is checked', async () => {
    mockReplies = { other: ['routine', 'phone_setting'], [ASKED_SYSTEM]: ['C', 'A'] };
    const r = await decideRequest('Wycisz dzwonek do 16:00', {});
    expect(r.decision).toMatchObject({ kind: 'do', tool: 'phone_setting' });
    expect(r.reply).toMatch(/routine > cannot > phone_setting/);
    expect(count(ASKED_SYSTEM)).toBe(2);
  });
});

describe('a photo sent with a pick of the picture maker', () => {
  it('one letter says whether the photo is to be changed', async () => {
    mockReplies = { other: ['make_picture'], [PHOTO_PICK_SYSTEM]: ['A'] };
    const changed = await decideRequest('Mach daraus ein Ölgemälde', { photo: true });
    expect(changed.decision).toEqual({ kind: 'do', tool: 'edit_photo' });
    expect(count(PHOTO_PICK_SYSTEM)).toBe(1);
    for (const letter of ['B', '', 'Hm']) {
      mockReplies = { other: ['make_picture'], [PHOTO_PICK_SYSTEM]: [letter] };
      const kept = await decideRequest('Zeichne dazu einen Leuchtturm bei Nacht', { photo: true });
      expect([letter, kept.decision]).toEqual([letter, { kind: 'do', tool: 'make_picture' }]);
    }
  });

  it('not asked without a photo, nor for another pick', async () => {
    mockReplies = { other: ['make_picture'], [ASKED_SYSTEM]: ['A'], [PHOTO_PICK_SYSTEM]: ['A'] };
    await decideRequest('Zeichne mir einen Fuchs im Schnee', {});
    mockReplies = { other: ['translate'], [ASKED_SYSTEM]: ['A'], [PHOTO_PICK_SYSTEM]: ['A'] };
    await decideRequest('Übersetze das Schild', { photo: true });
    expect(count(PHOTO_PICK_SYSTEM)).toBe(0);
  });
});
