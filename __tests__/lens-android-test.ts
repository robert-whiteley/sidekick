/**
 * Android's hand-off to Lens (src/integrations/lens.ts androidLens): the photo is copied into the
 * share folder, then sent to the Google app by its package, else the share sheet. Only the copy
 * leaves; the app itself uploads nothing.
 */
const mockShareFiles = jest.fn();
let mockNative: { shareFiles?: typeof mockShareFiles } | null = { shareFiles: mockShareFiles };

jest.mock('@/integrations/native', () => ({ integrationsNative: () => mockNative }));
jest.mock('@/integrations/share', () => ({
  copyForShare: jest.fn(async (_from: string, name: string, _src: string, mime?: string) => ({
    kind: 'photo',
    name,
    path: `/cache/share-out/1-1/${name}`,
    mime,
    bytes: 3,
    source: 'sent',
  })),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(),
}));

import { androidLens } from '@/integrations/lens';

describe('androidLens', () => {
  beforeEach(() => {
    mockShareFiles.mockReset();
    mockNative = { shareFiles: mockShareFiles };
  });

  it('sends the copy to the Google app, by its name for Share.kt', async () => {
    mockShareFiles.mockReturnValue(true);
    expect(await androidLens('file:///photos/x.png', 'image/png')).toBe('google');
    expect(mockShareFiles).toHaveBeenCalledTimes(1);
    expect(mockShareFiles).toHaveBeenCalledWith(
      ['/cache/share-out/1-1/photo.jpg'],
      ['image/png'],
      'google',
      '',
      null,
    );
  });

  it('uses the share sheet when the Google app is not there', async () => {
    mockShareFiles.mockImplementation((_p, _m, app: string) => app === '');
    expect(await androidLens('file:///x.jpg', 'image/jpeg')).toBe('sheet');
    expect(mockShareFiles.mock.calls.map((c) => c[2])).toEqual(['google', '']);
  });

  it('says false when nothing opens, or this is not Android with the module', async () => {
    mockShareFiles.mockReturnValue(false);
    expect(await androidLens('file:///x.jpg', 'image/jpeg')).toBe(false);
    mockShareFiles.mockImplementation(() => {
      throw new Error('x');
    });
    expect(await androidLens('file:///x.jpg', 'image/jpeg')).toBe(false);
    mockNative = null;
    expect(await androidLens('file:///x.jpg', 'image/jpeg')).toBe(false);
  });
});
