import {
  followupLineText,
  followupPrompt,
  nextOffer,
  offerText,
  OFFERS_PER_DAY,
  parseFollowups,
  parseTyped,
  TYPED_SYSTEM,
  typedExchange,
  typedPrompt,
  type Followup,
  type FollowupKind,
} from '@/memory/followup-logic';
import { exchangeText } from '@/memory/search-logic';
import { offerNewFollowup, resetOffers } from '@/engine/followup-offer';
import { notices as mockNotices } from '@/engine/notices';

const mockRows: Followup[] = [];
const mockUpdate = jest.fn();
const mockDismiss = jest.fn();
jest.mock('@/memory/followups', () => ({
  suggestedSince: async () => mockRows,
  updateFollowup: (...a: unknown[]) => mockUpdate(...a),
  dismissFollowup: (...a: unknown[]) => mockDismiss(...a),
}));
jest.mock('@/engine/followup-notify', () => ({ askNotificationPermission: async () => true }));

const NOW = new Date(2026, 11, 5, 10).getTime();
const row = (
  id: number,
  title: string,
  dueAt: number | null,
  kind: FollowupKind = 'todo',
): Followup => ({
  id,
  kind,
  title,
  dueAt,
  allDay: false,
  whenText: '',
  status: 'suggested',
  createdAt: NOW,
  sourceMomentId: null,
});

describe('typed lines read for follow-ups', () => {
  const ex = exchangeText('I must send the tax form by Friday', 'Good   luck\nwith it.');

  it('a chat exchange gives what was typed; both sides go to the forced choice', () => {
    expect(followupLineText('answer', ex)).toBe('I must send the tax form by Friday');
    expect(followupLineText('answer', 'Q: \nA: x')).toBeNull();
    expect(typedExchange(ex)).toEqual({
      asked: 'I must send the tax form by Friday',
      reply: 'Good luck with it.',
    });
    expect(typedPrompt(typedExchange(ex))).toBe(
      'Line: I must send the tax form by Friday\nReply: Good luck with it.',
    );
  });

  it('only a clear A is read; the prompt for said lines is as it was', () => {
    expect(parseTyped('A')).toBe(true);
    expect(parseTyped(' A.')).toBe(true);
    expect(parseTyped('B')).toBe(false);
    expect(parseTyped('')).toBe(false);
    expect(parseTyped('Answer')).toBe(false);
    expect(TYPED_SYSTEM.length).toBeLessThanOrEqual(1100);
    expect(followupPrompt([{ who: 'Me', text: 'I need to call Sam' }])).toContain(
      'Do not guess or add anything that was not said. If there are none, write exactly NONE.',
    );
  });

  it('a proposal from a typed line is read like any other', () => {
    const text = followupLineText('answer', ex)!;
    const got = parseFollowups('1 | todo | Send the tax form | Friday', [{ at: NOW, id: 7, text }]);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ kind: 'todo', sourceMomentId: 7 });
    expect(got[0].dueAt).not.toBeNull();
  });
});

describe('the offer in the chat', () => {
  beforeEach(() => {
    resetOffers();
    mockRows.length = 0;
    mockUpdate.mockClear();
    mockDismiss.mockClear();
    mockNotices.newChat();
  });

  it("the soonest is offered, and none past the day's limit", () => {
    const a = row(1, 'Buy stamps', null);
    const b = row(2, 'Call the vet', NOW + 3_600_000, 'reminder');
    expect(nextOffer([a, b], [], NOW)).toBe(b);
    expect(nextOffer([a, b], Array(OFFERS_PER_DAY).fill(NOW - 1000), NOW)).toBeNull();
    expect(nextOffer([a], Array(OFFERS_PER_DAY).fill(NOW - 2 * 86_400_000), NOW)).toBe(a);
    expect(nextOffer([{ ...a, status: 'approved' }], [], NOW)).toBeNull();
  });

  it('the card says what, when and what a tap does', () => {
    expect(offerText(row(1, 'Buy stamps', null), new Date(NOW))).toBe(
      'From what you said: “Buy stamps”. Keep it as a to-do?',
    );
    const t = offerText(row(2, 'Call the vet', NOW + 3_600_000), new Date(NOW));
    expect(t).toMatch(/“Call the vet” \(today .*\)\. Keep it as a reminder\?/);
    expect(offerText(row(3, 'Dentist', NOW + 86_400_000, 'event'), new Date(NOW))).toMatch(
      /Keep it as an event\?/,
    );
  });

  it('Add approves it, No thanks dismisses it, one card at a time', async () => {
    mockRows.push(row(1, 'Buy stamps', null));
    expect(await offerNewFollowup(NOW - 1, NOW)).toBe(true);
    expect(mockNotices.all).toHaveLength(1);
    expect(mockNotices.all[0].actions?.map((a) => a.label)).toEqual(['Add', 'No thanks']);
    mockNotices.act(mockNotices.all[0].key, 'add');
    await new Promise((r) => setTimeout(r, 0));
    expect(mockUpdate).toHaveBeenCalledWith(1, { status: 'approved' });

    mockRows.splice(0, 1, row(2, 'Call the vet', null), row(3, 'Water the plants', null));
    await offerNewFollowup(NOW, NOW + 1);
    mockRows.splice(0, 1);
    await offerNewFollowup(NOW, NOW + 2);
    expect(mockNotices.all).toHaveLength(1);
    mockNotices.act(mockNotices.all[0].key, 'no');
    await new Promise((r) => setTimeout(r, 0));
    expect(mockDismiss).toHaveBeenCalledWith(3);
    // The day's three are used up: the next one waits in Memory.
    mockRows.splice(0, 1, row(4, 'Post the letter', null));
    expect(await offerNewFollowup(NOW, NOW + 3)).toBe(false);
  });
});
