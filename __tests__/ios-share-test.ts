/**
 * Share to Sidekick on the iPhone: the Share sheet's extension (targets/share) leaves a share in
 * the App Group folder, the app reads it (ios/ShareInbox.swift → share-in.ts). Only the pieces
 * that can be checked without a phone: the JS side against a fake module, and that the extension,
 * the app and the config name the same group and a store-safe activation rule.
 */
import fs from 'node:fs';
import path from 'node:path';

import { parseShared, setIosShare, sharedKind, watchShares } from '@/engine/share-in';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
}));
jest.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('the iPhone share, JS side', () => {
  it('hands each waiting share to the chat once, as the same item an Android share is', () => {
    const waiting = [
      JSON.stringify({ text: 'https://example.org/a', subject: 'A page', at: 1 }),
      JSON.stringify({ imagePath: '/cache/shared/x.jpg', at: 2 }),
      null,
    ];
    setIosShare({ shareTake: () => waiting.shift() ?? null });
    const got: unknown[] = [];
    watchShares((i) => got.push(i));
    expect(got).toEqual([{ text: 'https://example.org/a', subject: 'A page', at: 1 }]);
    expect(sharedKind(got[0] as never)).toBe('link');
  });
  it('does nothing without the module, and ignores what is not a share', () => {
    setIosShare(null);
    const got: unknown[] = [];
    const stop = watchShares((i) => got.push(i));
    stop();
    expect(got).toEqual([]);
    expect(parseShared('not json')).toBeNull();
    expect(parseShared('{"at":1}')).toBeNull();
  });
});

describe('the extension and the app agree', () => {
  const group = 'group.app.ondevice.sidekick';
  it('use one App Group', () => {
    expect(read('targets/share/ShareViewController.swift')).toContain(`"${group}"`);
    expect(read('modules/sidekick-native/ios/ShareInbox.swift')).toContain(`"${group}"`);
    expect(read('targets/share/expo-target.config.js')).toContain(`'${group}'`);
    const app = JSON.parse(read('app.json')) as {
      expo: { ios: { entitlements: Record<string, string[]> } };
    };
    expect(app.expo.ios.entitlements['com.apple.security.application-groups']).toContain(group);
  });
  it('list what it takes: a store build refuses TRUEPREDICATE', () => {
    const plist = read('targets/share/Info.plist');
    expect(plist).not.toMatch(/TRUEPREDICATE/);
    expect(plist).toContain('NSExtensionActivationSupportsWebURLWithMaxCount');
    expect(plist).toContain('com.apple.share-services');
    expect(plist).toContain('$(PRODUCT_MODULE_NAME).ShareViewController');
  });
  it('writes what the app reads: the same JSON keys as the Android share', () => {
    const ext = read('targets/share/ShareViewController.swift');
    for (const key of [
      'text',
      'subject',
      'imagePath',
      'filePath',
      'mime',
      'fileName',
      'fileError',
      'at',
    ])
      expect(ext).toContain(`"${key}"`);
  });
  it('the extension has no network code and no tracking', () => {
    const ext = read('targets/share/ShareViewController.swift');
    expect(ext).not.toMatch(/URLSession|URLRequest|Alamofire|WKWebView/);
  });
});
