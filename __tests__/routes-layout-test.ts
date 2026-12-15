// Expo Router: every file in src/app is a screen (or _layout) with a default export; components,
// hooks and helpers live outside src/app.
declare const __dirname: string;
const fs = jest.requireActual<{
  readFileSync: (p: string, e: string) => string;
  readdirSync: (
    p: string,
    o: { withFileTypes: true },
  ) => { name: string; isDirectory: () => boolean }[];
}>('fs');
const root = `${__dirname}/..`;

function files(dir: string): string[] {
  return fs
    .readdirSync(`${root}/${dir}`, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
}

describe('src/app holds only routes', () => {
  it('each file is a .tsx screen with a default export', () => {
    const bad = files('src/app').filter(
      (p) => !p.endsWith('.tsx') || !/export default/.test(fs.readFileSync(`${root}/${p}`, 'utf8')),
    );
    expect(bad).toEqual([]);
  });
});

/**
 * The Ask Sidekick bar (features/ask/AskBar.tsx, the main chat) is docked on every page that is
 * not the chat itself: a page is built on features/settings/Page, which carries it, or renders
 * the bar itself. The chat, the speed test (a development screen), the erase brush (the whole
 * screen is the photo and its two buttons) and live captions (the whole screen is the large
 * text, and the microphone is hearing for it) and the in-app browser (the whole screen is the
 * web page, with its own question box for the page) have none.
 */
describe('the Ask Sidekick bar is on every page', () => {
  const NO_BAR = [
    'src/app/_layout.tsx',
    'src/app/index.tsx',
    'src/app/bench.tsx',
    'src/app/erase.tsx',
    'src/app/captions.tsx',
    // The in-app browser is the whole screen as a web page, with its own "ask about this page" dock.
    'src/app/browser.tsx',
  ];
  const read = (p: string) => fs.readFileSync(`${root}/${p}`, 'utf8');
  /** The route's own source and that of the screen component it renders from src/features. */
  const sources = (p: string) => {
    const src = read(p);
    const screens = [...src.matchAll(/from '@\/(features\/[\w/-]+Screen)'/g)].map((m) =>
      read(`src/${m[1]}.tsx`),
    );
    return [src, ...screens].join('\n');
  };

  it('each route is built on the page with the bar, or renders the bar', () => {
    const without = files('src/app')
      .filter((p) => !NO_BAR.includes(p))
      .filter((p) => !/features\/settings\/Page'|<AskBar\b/.test(sources(p)));
    expect(without).toEqual([]);
  });

  it('no screen uses the plain page, which has no bar', () => {
    const plain = [...files('src/app'), ...files('src/features')]
      .filter((p) => p.endsWith('.tsx') && p !== 'src/features/settings/Page.tsx')
      .filter((p) => /import \{[^}]*\bPage\b[^}]*\} from '@\/ui(\/Layout)?'/.test(read(p)));
    expect(plain).toEqual([]);
  });
});
