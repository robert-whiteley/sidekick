import {
  BackgroundBudget,
  BUDGET_WINDOW_MS,
  heldBack,
  levelFromStatus,
  MIN_GAP_MS,
} from '@/engine/background-budget';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const S = 1000;
const MIN = 60 * S;

describe('background pass budget', () => {
  it('lets a pass start when nothing ran', () => {
    expect(new BackgroundBudget().refusal(0, 'cool')).toBeNull();
  });

  it('keeps a gap after each pass', () => {
    const b = new BackgroundBudget();
    b.record(0, 10 * S);
    expect(b.refusal(10 * S + MIN_GAP_MS - 1, 'cool')).toBe('just ran');
    expect(b.refusal(10 * S + MIN_GAP_MS, 'cool')).toBeNull();
  });

  it('caps the model at 15% of any 10 minutes (the vc18 hour had it busy nearly all the time)', () => {
    const b = new BackgroundBudget();
    // Back-to-back passes, as under steady talk: each 15 s, started as soon as allowed.
    let now = 0;
    let busy = 0;
    const hour = 60 * MIN;
    while (now < hour) {
      if (b.refusal(now, 'cool') == null) {
        b.record(now, now + 15 * S);
        busy += 15 * S;
        now += 15 * S;
      } else now += S;
    }
    // Never more than the share per window, give or take the one pass that crosses the line.
    expect(busy / hour).toBeLessThanOrEqual(0.15 + 15 / 600);
    expect(busy / hour).toBeGreaterThan(0.1); // and the work still gets done
    expect(b.used(hour)).toBeLessThanOrEqual(BUDGET_WINDOW_MS * 0.15 + 15 * S);
  });

  it('halves the share when warm and stops when hot', () => {
    const b = new BackgroundBudget();
    b.record(0, 50 * S);
    const t = 2 * MIN;
    expect(b.refusal(t, 'cool')).toBeNull(); // 50 of 90 s
    expect(b.refusal(t, 'warm')).toMatch(/^budget used \(50 of 45 s/);
    expect(b.refusal(t, 'hot')).toBe('phone hot');
    expect(new BackgroundBudget().refusal(0, 'hot')).toBe('phone hot');
  });

  it('forgets passes older than the window', () => {
    const b = new BackgroundBudget();
    b.record(0, 90 * S);
    expect(b.refusal(5 * MIN, 'cool')).toMatch(/^budget used/);
    expect(b.used(BUDGET_WINDOW_MS + 45 * S)).toBe(45 * S); // half of it has left the window
    expect(b.refusal(BUDGET_WINDOW_MS + 45 * S, 'cool')).toBeNull();
    expect(b.used(BUDGET_WINDOW_MS + 90 * S)).toBe(0);
  });

  it('reads the thermal status as a level', () => {
    expect(levelFromStatus(undefined)).toBe('cool');
    expect(levelFromStatus(-1)).toBe('cool');
    expect(levelFromStatus(1)).toBe('cool');
    expect(levelFromStatus(2)).toBe('warm');
    expect(levelFromStatus(3)).toBe('hot');
    expect(levelFromStatus(6)).toBe('hot');
  });

  it('tells a held-back pass from a failure', () => {
    expect(heldBack(Object.assign(new Error('x'), { name: 'BackgroundCancelled' }))).toBe(true);
    expect(heldBack(Object.assign(new Error('x'), { name: 'BackgroundDeferred' }))).toBe(true);
    expect(heldBack(new Error('Task cancelled'))).toBe(false);
    expect(heldBack(null)).toBe(false);
  });
});
