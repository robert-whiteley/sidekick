/**
 * Birthdays from contacts on Android: expo-contacts has no birthday field there (asking for it
 * rejects the whole call, emulator h2h R13), so the dated entry labelled birthday is read.
 */
import { Platform } from 'react-native';

import { birthdayNamedIn } from '../src/integrations/extras';

const mockGetAll = jest.fn();

jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
jest.mock('../src/engine/settings', () => ({ getSettings: () => ({}), updateSettings: () => {} }));
jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('expo-contacts', () => ({
  ContactField: {
    FULL_NAME: 'fullName',
    NICKNAME: 'nickname',
    BIRTHDAY: 'birthday',
    DATES: 'dates',
  },
  Contact: { getAllDetails: (...a: unknown[]) => mockGetAll(...a) },
}));
jest.mock('../src/integrations/prefs', () => ({ isOn: () => true }));
jest.mock('../src/integrations/contacts', () => ({
  ...jest.requireActual('../src/integrations/contacts'),
  contactsAllowed: async () => true,
}));

const now = new Date(2026, 11, 8, 12);

describe('birthdayNamedIn on Android', () => {
  beforeEach(() => {
    mockGetAll.mockReset();
    Platform.OS = 'android';
  });
  it('asks for dates, not birthday, and finds the contact named in the text', async () => {
    mockGetAll.mockResolvedValue([
      {
        fullName: 'Ines Varga',
        dates: [{ label: 'birthday', date: { day: 19, month: 12, year: 1990 } }],
      },
      { fullName: 'Sam Lee', dates: [] },
    ]);
    const line = await birthdayNamedIn('Ines’s birthday', now);
    expect(mockGetAll.mock.calls[0][0]).toEqual(['fullName', 'dates']);
    expect(line).toContain('Ines Varga');
    expect(line).toContain('in 11 days');
  });
  it('is null when no contact is named', async () => {
    mockGetAll.mockResolvedValue([
      { fullName: 'Ines Varga', dates: [{ label: 'birthday', date: { day: 19, month: 12 } }] },
    ]);
    expect(await birthdayNamedIn('the big day', now)).toBeNull();
  });
});
