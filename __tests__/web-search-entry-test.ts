/**
 * "Search the web for …" opens the in-app browser (docs/retest/feat-in-app-browser-1215.md row 4).
 * On the Pixel 5 (15 Dec) the sorter chose research for it and a long report came back with no
 * browser. Here the real tool layer runs the model's choice: research with its `browse` argument
 * (the model's word that I asked to search myself) and app_search on the web both become a reply
 * that opens the in-app browser at once, with the link under it; research without it stays a
 * report. The real extras handler decides it, with the phone online and Online on.
 */
// The words of a search are read by the model before they leave (query-check-test.ts): not here.
import { Platform } from 'react-native';

import { runTool } from '@/engine/tools';
import { validateCall } from '@/engine/tools-logic';

jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

jest.mock('@/engine/approvals', () => ({ gateTool: async () => ({ ok: true, request: null }) }));
jest.mock('expo', () => ({
  requireOptionalNativeModule: () => null,
  requireNativeModule: () => ({}),
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));
let mockLookupOn = true;
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ webLookup: mockLookupOn }),
  onSettingsChange: () => () => {},
}));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/interpreter', () => ({}));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/actions', () => ({ planIntent: jest.fn() }));
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/activity', () => ({ searchActivity: jest.fn(), addActivity: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

const NOW = new Date(2026, 11, 15, 12, 0);
const ctx = { log: () => {}, now: NOW };

beforeAll(() => {
  Platform.OS = 'android';
});
afterAll(() => {
  Platform.OS = 'ios';
});
beforeEach(() => {
  mockLookupOn = true;
});

describe('an explicit web search opens the in-app browser', () => {
  it('research the model marks as my own search: the browser on the words, not a report', async () => {
    const args = { topic: 'cheap train tickets to Leeds', browse: true };
    expect(validateCall({ tool: 'research', args }).ok).toBe(true);
    const r = await runTool(
      'research',
      args,
      'search the web for cheap train tickets to Leeds',
      ctx,
      NOW,
    );
    expect(r).toMatchObject({
      kind: 'plan',
      plan: {
        kind: 'reply',
        browserQuery: 'cheap train tickets to Leeds',
        openBrowser: true,
      },
    });
  });

  it('research asked as research stays a report', async () => {
    const r = await runTool(
      'research',
      { topic: 'heat pumps', deep: false },
      'Research heat pumps',
      ctx,
      NOW,
    );
    expect(r).toMatchObject({ kind: 'research', topic: 'heat pumps' });
  });

  it('app_search on the web opens the browser at once too', async () => {
    const r = await runTool(
      'app_search',
      { app: 'web', query: 'ramen near the station' },
      'q',
      ctx,
      NOW,
    );
    expect(r).toMatchObject({
      kind: 'plan',
      plan: { openBrowser: true, browserQuery: 'ramen near the station' },
    });
  });

  it('with Online off the link waits for a tap (nothing opens on its own)', async () => {
    mockLookupOn = false;
    const r = await runTool('app_search', { app: 'web', query: 'ramen' }, 'q', ctx, NOW);
    expect(r).toMatchObject({ kind: 'plan', plan: { browserQuery: 'ramen' } });
    expect((r as { plan: { openBrowser?: boolean } }).plan.openBrowser).toBeFalsy();
  });
});
