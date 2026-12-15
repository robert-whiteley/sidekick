/**
 * "Always allow for this" grants live in the settings store: turning "Ask before using other
 * apps" off or on again clears them (a data reset wipes the whole store).
 */
const mockKv = new Map<string, string>();
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string) => void mockKv.set(k, v),
  },
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const st = () => require('@/engine/settings') as typeof import('@/engine/settings');
/* eslint-enable @typescript-eslint/no-require-imports */

describe('always-allowed reads in the settings', () => {
  it('starts empty and survives other changes', () => {
    expect(st().getSettings().alwaysAllowReads).toEqual([]);
    st().updateSettings({ alwaysAllowReads: ['calls'] });
    st().updateSettings({ actionSend: 'ask' });
    expect(st().getSettings().alwaysAllowReads).toEqual(['calls']);
  });
  it('turning the setting off and on again clears them', () => {
    st().updateSettings({ alwaysAllowReads: ['calls'] });
    st().updateSettings({ askBeforeApps: false });
    expect(st().getSettings().alwaysAllowReads).toEqual([]);
    st().updateSettings({ alwaysAllowReads: ['calls'] });
    st().updateSettings({ askBeforeApps: true });
    expect(st().getSettings().alwaysAllowReads).toEqual([]);
  });
  it('writing the same value keeps them', () => {
    st().updateSettings({ alwaysAllowReads: ['calls'] });
    st().updateSettings({ askBeforeApps: st().getSettings().askBeforeApps });
    expect(st().getSettings().alwaysAllowReads).toEqual(['calls']);
  });
});
