/** The first-run picker: the core list, no permission asked by the list itself, and what each answer means. */
import {
  CORE_PICKS,
  OUTCOME_TEXT,
  outcomeOf,
  picksFor,
} from '@/features/onboarding/integration-picker-logic';
import { settingById } from '@/engine/settings-registry';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { accessSetting } = require('@/engine/access') as typeof import('@/engine/access');

describe('the picker offers the core integrations', () => {
  it('has contacts, calendar, photos, messages, email, music, location and calls', () => {
    expect(CORE_PICKS.map((p) => p.id)).toEqual([
      'contacts',
      'calendar',
      'photos',
      'messages',
      'email',
      'music',
      'location',
      'calls',
    ]);
  });
  it('every permission it names exists as a setting with a name and a description', () => {
    for (const p of CORE_PICKS)
      for (const id of [p.access.android, p.access.ios]) {
        if (!id) continue;
        const d = accessSetting(id);
        expect(settingById(d.id)?.desc).toBeTruthy();
      }
  });
  it('an item with no permission says so, and is not ticked for the phone to ask', () => {
    for (const p of CORE_PICKS) {
      if (!p.access.android && !p.access.ios) expect(p.noPermission).toBeTruthy();
    }
    expect(picksFor('ios').find((p) => p.id === 'calls')?.permission).toBeNull();
    expect(picksFor('android').find((p) => p.id === 'calls')?.permission).toBe('phoneCalls');
  });
});

describe('answers', () => {
  it('allowed, refused once, and "don\'t ask again" (only the phone\'s settings now)', () => {
    expect(outcomeOf(true, 'allowed')).toBe('allowed');
    expect(outcomeOf(false, 'ask')).toBe('not-allowed');
    expect(outcomeOf(false, 'settings')).toBe('open-settings');
    expect(outcomeOf('later', 'ask')).toBe('later');
    expect(outcomeOf('later', 'allowed')).toBe('allowed');
    expect(OUTCOME_TEXT['open-settings']).toMatch(/open its settings/);
  });
});
