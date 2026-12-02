import { readFileSync } from 'fs';
import { join } from 'path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addProfileable } = require('../plugins/with-profileable');

type Manifest = {
  manifest: {
    $: Record<string, string>;
    application?: { $: Record<string, string>; profileable?: { $: Record<string, string> }[] }[];
  };
};

const manifest = (profileable?: { $: Record<string, string> }[]): Manifest => ({
  manifest: {
    $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
    application: [
      { $: { 'android:name': '.MainApplication' }, ...(profileable && { profileable }) },
    ],
  },
});

describe('with-profileable plugin', () => {
  it('adds <profileable android:shell="true"/> to the application', () => {
    const out: Manifest = addProfileable(manifest());
    expect(out.manifest.application?.[0].profileable).toEqual([{ $: { 'android:shell': 'true' } }]);
  });

  it('keeps a single element when run twice, and keeps its other attributes', () => {
    const out: Manifest = addProfileable(
      addProfileable(manifest([{ $: { 'android:enabled': 'true', 'android:shell': 'false' } }])),
    );
    expect(out.manifest.application?.[0].profileable).toEqual([
      { $: { 'android:enabled': 'true', 'android:shell': 'true' } },
    ]);
  });

  it('is listed in app.json', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '../app.json'), 'utf8'));
    expect(app.expo.plugins).toContain('./plugins/with-profileable');
  });
});
