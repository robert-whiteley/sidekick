/**
 * "Cafes near me" in the maps search (integrations/extras.ts): with no signal, or with no maps
 * app, the offline places pack answers with the nearest matches; with signal and a maps app the
 * hand-off opens as before; with no pack and no signal the reply still names an offline maps app.
 */
// The words of a search are read by the model before they leave (query-check-test.ts): not here.
import { Platform } from 'react-native';

import { runExtra } from '@/integrations/extras';

jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

const mockNative = { isInstalled: jest.fn(), openLink: jest.fn() };
const mockPacks = { placesInstalled: jest.fn(), placesAnswer: jest.fn() };
const mockNet = jest.fn();

jest.mock('@/integrations/native', () => ({ integrationsNative: () => mockNative }));
jest.mock('expo-network', () => ({ getNetworkStateAsync: () => mockNet() }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ webLookup: true }) }));
jest.mock('@/integrations/prefs', () => ({ isOn: () => true }));
jest.mock('@/engine/knowledge-packs', () => ({
  placesInstalled: () => mockPacks.placesInstalled(),
  placesAnswer: (q: string, at: unknown) => mockPacks.placesAnswer(q, at),
}));
jest.mock('@/engine/places', () => ({
  here: () => ({ lat: 51.75, lon: -1.25, place: null, at: 1 }),
}));
jest.mock('@/engine/access', () => ({ needAccess: jest.fn() }));
jest.mock('@/engine/battery', () => ({ batteryState: jest.fn() }));
jest.mock('@/ui/Dialog', () => ({ askOrGiveUp: jest.fn() }));
jest.mock('@/engine/permission-guard', () => ({ whileAsking: (f: () => unknown) => f() }));

const online = (on: boolean) =>
  mockNet.mockResolvedValue({ isConnected: on, isInternetReachable: on });
const search = () => runExtra({ type: 'search', app: 'maps', query: 'a pharmacy' });

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'android';
  mockNative.openLink.mockReturnValue(true);
  mockPacks.placesInstalled.mockReturnValue(true);
  mockPacks.placesAnswer.mockReturnValue('Closest on this phone:\n1. Corner Pharmacy');
});

describe('maps search with the places pack', () => {
  it('answers from the pack offline, even with Google Maps installed (it has no map without signal)', async () => {
    online(false);
    mockNative.isInstalled.mockReturnValue(true);
    const r = await search();
    expect(r).toMatchObject({ kind: 'reply', text: expect.stringContaining('Corner Pharmacy') });
    expect(mockPacks.placesAnswer).toHaveBeenCalledWith('a pharmacy', { lat: 51.75, lon: -1.25 });
    expect(mockNative.openLink).not.toHaveBeenCalled();
  });
  it('answers from the pack when no maps app is installed', async () => {
    online(true);
    mockNative.isInstalled.mockReturnValue(false);
    const r = await search();
    expect(r).toMatchObject({ text: expect.stringContaining('Corner Pharmacy') });
  });
  it('opens the maps app as before when online and one is installed', async () => {
    online(true);
    mockNative.isInstalled.mockReturnValue(true);
    const r = await search();
    expect(mockNative.openLink).toHaveBeenCalled();
    expect(r).toMatchObject({ done: true });
    expect(mockPacks.placesAnswer).not.toHaveBeenCalled();
  });
  it('falls back to the offline maps app line when the pack knows nothing', async () => {
    online(false);
    mockNative.isInstalled.mockReturnValue(false);
    mockNative.openLink.mockReturnValue(false);
    mockPacks.placesAnswer.mockReturnValue(null);
    const r = await search();
    expect(r).toMatchObject({ text: expect.stringMatching(/offline maps app/) });
  });
  it('does not touch the pack when none is installed', async () => {
    online(false);
    mockNative.isInstalled.mockReturnValue(false);
    mockNative.openLink.mockReturnValue(false);
    mockPacks.placesInstalled.mockReturnValue(false);
    await search();
    expect(mockPacks.placesAnswer).not.toHaveBeenCalled();
  });
});
