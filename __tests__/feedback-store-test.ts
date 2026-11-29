import {
  addFeedback,
  clearFeedback,
  deleteFeedback,
  FEEDBACK_KEY,
  FEEDBACK_MAX,
  FEEDBACK_TEXT_MAX,
  feedbackShareText,
  listFeedback,
  parseFeedback,
  withFeedback,
} from '@/engine/feedback-store';

const mockKv: Record<string, string | null> = {};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string | null) => {
      mockKv[k] = v;
    },
  },
}));

beforeEach(() => {
  mockKv[FEEDBACK_KEY] = null;
});

describe('the list', () => {
  it('adds an entry with its time, tidied and clipped; an empty one changes nothing', () => {
    const a = withFeedback([], '  the mic button\n is too small ', 1000);
    expect(a).toEqual([{ id: 'fb1000', text: 'the mic button is too small', at: 1000 }]);
    expect(withFeedback(a, '   ', 2000)).toBe(a);
    const same = withFeedback(a, 'again', 1000);
    expect(same.map((x) => x.id)).toEqual(['fb1000', 'fb1000-1']);
    expect(withFeedback([], 'x'.repeat(FEEDBACK_TEXT_MAX + 50), 1)[0].text).toHaveLength(
      FEEDBACK_TEXT_MAX,
    );
  });

  it('keeps the newest entries only', () => {
    let items = withFeedback([], 'first', 0);
    for (let i = 1; i <= FEEDBACK_MAX; i++) items = withFeedback(items, `n${i}`, i);
    expect(items).toHaveLength(FEEDBACK_MAX);
    expect(items[0].text).toBe('n1');
  });

  it('reads only well-formed entries', () => {
    expect(parseFeedback(null)).toEqual([]);
    expect(parseFeedback('not json')).toEqual([]);
    expect(parseFeedback('[{"id":"a","text":"t","at":1},{"id":2},"x"]')).toEqual([
      { id: 'a', text: 't', at: 1 },
    ]);
  });

  it('the text to share has every entry with its date, oldest first', () => {
    const items = withFeedback(
      withFeedback([], 'the mic button is too small', Date.UTC(2026, 10, 28, 9)),
      'answers are slow',
      Date.UTC(2026, 10, 29, 9),
    );
    expect(feedbackShareText(items)).toBe(
      '2026-11-28: the mic button is too small\n2026-11-29: answers are slow',
    );
  });
});

describe('on the phone', () => {
  it('is kept in the key-value store, and can be deleted one by one or all', () => {
    expect(addFeedback('the mic button is too small', 1000)).toBe(true);
    expect(addFeedback('answers are slow', 2000)).toBe(true);
    expect(addFeedback('', 3000)).toBe(false);
    expect(listFeedback().map((x) => x.text)).toEqual([
      'the mic button is too small',
      'answers are slow',
    ]);
    deleteFeedback('fb1000');
    expect(listFeedback().map((x) => x.text)).toEqual(['answers are slow']);
    clearFeedback();
    expect(listFeedback()).toEqual([]);
    expect(mockKv[FEEDBACK_KEY]).toBeNull();
  });
});
