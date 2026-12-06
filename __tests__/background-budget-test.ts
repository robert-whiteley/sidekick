import {
  BackgroundBudget,
  BUDGET_WINDOW_MS,
  DEFAULT_ESTIMATE_MS,
  heldBack,
  levelFromStatus,
  MIN_GAP_MS,
  RECENT_PASSES,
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
    let most = 0;
    const hour = 60 * MIN;
    while (now < hour) {
      if (b.refusal(now, 'cool', 'facts') == null) {
        b.record(now, now + 15 * S, 'facts');
        busy += 15 * S;
        now += 15 * S;
        most = Math.max(most, b.used(now));
      } else now += S;
    }
    // Never more than the share in any window: no pass crosses the line.
    expect(busy / hour).toBeLessThanOrEqual(0.15);
    expect(most).toBeLessThanOrEqual(BUDGET_WINDOW_MS * 0.15);
    expect(busy / hour).toBeGreaterThan(0.1); // and the work still gets done
  });

  it("starts no pass whose expected time is more than what's left (vc21: 117 of 90 s)", () => {
    const b = new BackgroundBudget();
    // 80 of 90 s used; a follow-ups pass measured at ~12.8 s doesn't fit in the 10 s left.
    b.record(0, 12_800, 'followups');
    b.record(40 * S, 40 * S + 67_200);
    const t = 3 * MIN;
    expect(b.used(t)).toBe(80 * S);
    expect(b.estimate('followups')).toBe(12_800);
    expect(b.refusal(t, 'cool', 'followups')).toBe(
      'budget used (80 of 90 s in 10 min; followups needs ~12.8 s)',
    );
    // A kind measured short enough still fits.
    b.record(-20 * S, -20 * S + 4 * S, 'names');
    expect(b.refusal(t, 'cool', 'names')).toBeNull();
  });

  it('assumes the default time for a kind not measured yet', () => {
    const b = new BackgroundBudget();
    b.record(0, 90 * S - DEFAULT_ESTIMATE_MS + 1);
    const t = 2 * MIN;
    expect(b.estimate('facts')).toBe(DEFAULT_ESTIMATE_MS);
    expect(b.refusal(t, 'cool', 'facts')).toMatch(/needs ~15\.0 s\)$/);
    expect(b.refusal(t, 'cool')).toMatch(/^budget used/);
  });

  it('plans for the longest of the recent passes, not their average (vc23: 4.6–17.8 s)', () => {
    const b = new BackgroundBudget();
    b.record(0, 10 * S, 'names');
    expect(b.estimate('names')).toBe(10 * S);
    b.record(60 * S, 60 * S + 17_800, 'names');
    b.record(120 * S, 120 * S + 4_600, 'names');
    expect(b.estimate('names')).toBe(17_800);
    // The long one is forgotten once RECENT_PASSES shorter ones have been measured after it.
    for (let i = 0; i < RECENT_PASSES - 2; i++)
      b.record(200 * S + i * 30 * S, 200 * S + i * 30 * S + 5 * S, 'names');
    expect(b.estimate('names')).toBe(17_800);
    b.record(400 * S, 405 * S, 'names');
    expect(b.estimate('names')).toBe(5 * S);
    b.reset();
    expect(b.estimate('names')).toBe(DEFAULT_ESTIMATE_MS);
  });

  it('holds back the vc23 names pass: started at 73 s used, it took 17.7 s (ended at 91)', () => {
    const b = new BackgroundBudget();
    // Earlier names passes: 11 s on average, 17.8 s at the most.
    b.record(0, 6 * S, 'names');
    b.record(30 * S, 30 * S + 17_800, 'names');
    b.record(60 * S, 60 * S + 9_200, 'names');
    b.record(100 * S, 100 * S + 40 * S); // 73 s used in all
    const t = 4 * MIN;
    expect(Math.round(b.used(t) / S)).toBe(73);
    expect(b.refusal(t, 'cool', 'names')).toBe(
      'budget used (73 of 90 s in 10 min; names needs ~17.8 s)',
    );
  });

  it('a pass queued behind another is checked again once that one has ended', () => {
    const b = new BackgroundBudget(BUDGET_WINDOW_MS, undefined, 0);
    b.record(0, 6 * S, 'names');
    b.record(20 * S, 28 * S, 'followups');
    b.record(40 * S, 40 * S + 61 * S); // 75 s used in all
    const t = 3 * MIN;
    // Both fit when they are queued together: 75 + 6 and 75 + 8.
    expect(b.refusal(t, 'cool', 'names')).toBeNull();
    expect(b.refusal(t, 'cool', 'followups')).toBeNull();
    // The names pass runs long (9 s); as follow-ups reaches the model, 84 + 8 no longer fits.
    b.record(t, t + 9 * S, 'names');
    expect(b.refusal(t + 9 * S, 'cool', 'followups')).toBe(
      'budget used (84 of 90 s in 10 min; followups needs ~8.0 s)',
    );
  });

  it('still rolls the window: a held-back pass starts once old passes leave it', () => {
    const b = new BackgroundBudget();
    b.record(0, 10 * S, 'facts');
    b.record(30 * S, 105 * S); // 85 of 90 s
    expect(b.refusal(5 * MIN, 'cool', 'facts')).toMatch(/^budget used \(85 of 90 s/);
    // At window + 5 s the first pass has half left the window: 80 s used, 10 s needed: fits.
    expect(b.refusal(BUDGET_WINDOW_MS + 4 * S, 'cool', 'facts')).toMatch(/^budget used/);
    expect(b.refusal(BUDGET_WINDOW_MS + 5 * S, 'cool', 'facts')).toBeNull();
  });

  it('lets a kind longer than the whole share run in an empty window only', () => {
    const b = new BackgroundBudget();
    b.record(0, 60 * S, 'photos');
    expect(b.refusal(2 * MIN, 'warm', 'photos')).toMatch(/^budget used/); // 45 s when warm
    expect(b.refusal(BUDGET_WINDOW_MS + 60 * S, 'warm', 'photos')).toBeNull();
  });

  it('halves the share when warm and stops when hot', () => {
    const b = new BackgroundBudget();
    b.record(0, 50 * S);
    const t = 2 * MIN;
    expect(b.refusal(t, 'cool')).toBeNull(); // 50 + 15 of 90 s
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
