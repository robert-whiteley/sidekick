// Every build variant (store, debug, replay) takes the same shares: pictures from a Files app
// (ACTION_SEND, and ACTION_SEND_MULTIPLE from a multi-select) as well as text. The plugin adds the
// filters; scripts/check-share-filters.mjs checks them in the built APK's manifest.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (
    c: string,
    a: string[],
    o: object,
  ) => { status: number; stdout: string; stderr: string };
}>('child_process');
const fs = jest.requireActual<typeof import('fs')>('fs');
const os = jest.requireActual<typeof import('os')>('os');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../plugins/with-share-target') as {
  addShareFilters: (a: Record<string, unknown>) => { 'intent-filter': Filter[] };
  ACTIONS: string[];
  TYPES: string[];
};
type Filter = {
  action?: { $: Record<string, string> }[];
  data?: { $: Record<string, string> }[];
};

const pairs = (a: { 'intent-filter': Filter[] }) =>
  a['intent-filter'].flatMap((f) =>
    (f.action ?? []).flatMap((x) =>
      (f.data ?? []).map((d) => `${x.$['android:name']} ${d.$['android:mimeType']}`),
    ),
  );

describe('the share filters the plugin adds', () => {
  it('has SEND and SEND_MULTIPLE for pictures and every other type', () => {
    const got = pairs(plugin.addShareFilters({ 'intent-filter': [] }));
    for (const a of ['android.intent.action.SEND', 'android.intent.action.SEND_MULTIPLE'])
      for (const t of ['text/*', 'image/*', 'application/*', 'audio/*', 'video/*', '*/*'])
        expect(got).toContain(`${a} ${t}`);
  });

  it('keeps other filters and does not add its own twice', () => {
    const main = {
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }] }],
    };
    const once = plugin.addShareFilters(main);
    const n = once['intent-filter'].length;
    expect(plugin.addShareFilters(once)['intent-filter'].length).toBe(n);
    expect(
      once['intent-filter'].some((f) =>
        (f.action ?? []).some((a) => a.$['android:name'] === 'android.intent.action.MAIN'),
      ),
    ).toBe(true);
  });

  it('is applied to the main activity only, whatever the build type: nothing variant-specific edits it', () => {
    // The replay build changes the debug build type's id and name (patch-replay-id.sh) and adds
    // its own activity in the debug source set; neither touches the main activity's filters.
    const root = `${__dirname}/..`;
    const script = fs.readFileSync(`${root}/scripts/video-fixtures/patch-replay-id.sh`, 'utf8');
    expect(script).not.toMatch(/intent-filter|SEND|mimeType/);
    const debug = fs.readFileSync(
      `${root}/modules/sidekick-native/android/src/debug/AndroidManifest.xml`,
      'utf8',
    );
    expect(debug).not.toMatch(/android\.intent\.action\.SEND/);
    expect(debug).not.toMatch(/tools:node/);
  });
});

describe('scripts/check-share-filters.mjs', () => {
  const tree = (pairsIn: [string, string][]) =>
    [
      'N: android=http://schemas.android.com/apk/res/android',
      '  E: manifest',
      '    E: application',
      '      E: activity',
      '        A: http://schemas.android.com/apk/res/android:name(0x01010003)=".MainActivity"',
      ...pairsIn.flatMap(([a, t]) => [
        '        E: intent-filter',
        `          E: action`,
        `            A: http://schemas.android.com/apk/res/android:name(0x01010003)="${a}"`,
        '          E: category',
        '            A: http://schemas.android.com/apk/res/android:name(0x01010003)="android.intent.category.DEFAULT"',
        '          E: data',
        `            A: http://schemas.android.com/apk/res/android:mimeType(0x01010026)="${t}"`,
      ]),
    ].join('\n');
  const run = (text: string) => {
    const f = `${os.tmpdir()}/share-tree-${process.pid}-${Math.random()}.txt`;
    fs.writeFileSync(f, text);
    try {
      return cp.spawnSync('node', [`${__dirname}/../scripts/check-share-filters.mjs`, f], {
        encoding: 'utf8',
      });
    } finally {
      fs.unlinkSync(f);
    }
  };
  const all: [string, string][] = plugin.ACTIONS.flatMap((a) =>
    plugin.TYPES.map((t) => [a, t] as [string, string]),
  );

  it('passes a manifest with every share filter', () => {
    expect(run(tree(all)).status).toBe(0);
  });

  it('names what a variant is missing (pictures by multiple send)', () => {
    const r = run(tree(all.filter(([a, t]) => !(a.endsWith('SEND_MULTIPLE') && t === 'image/*'))));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('android.intent.action.SEND_MULTIPLE image/*');
    expect(r.stderr).not.toContain('android.intent.action.SEND image/*');
  });

  it('fails when pictures are not taken at all', () => {
    const r = run(tree(all.filter(([, t]) => t !== 'image/*')));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('android.intent.action.SEND image/*');
  });
});
