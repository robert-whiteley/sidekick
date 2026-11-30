// No workflow or script starts a build on EAS's servers: those use the free plan's monthly build
// quota (it ran out, 30 Nov 2026; the owner never pays). Builds run with `eas build --local`
// (release.yml: on GitHub's runners); build:view, build:list, build:version and submit are fine.
// The same rule for commands Claude runs: scripts/claude-guard.py.
declare const __dirname: string;
const fs = jest.requireActual<{
  readdirSync: (
    p: string,
    o: { withFileTypes: true },
  ) => { name: string; isDirectory(): boolean }[];
  readFileSync: (p: string, e: string) => string;
}>('fs');

const root = `${__dirname}/..`;

function files(dir: string): string[] {
  return fs
    .readdirSync(`${root}/${dir}`, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
}

const CLOUD =
  /\beas(?:-cli(?:@[\w.-]+)?)?\s+(build(?::(?:dev|resign|internal))?|workflow:run)(?=$|[\s"'`;)])/g;
// execFileSync('eas', ['build', ...]) and the like.
const ARGV =
  /['"]eas(?:-cli)?['"]\s*,\s*\[\s*['"](build(?::(?:dev|resign|internal))?|workflow:run)['"]([^\]]*)\]/g;

// The cloud builds a file would start, as the lines that start them.
function cloudBuilds(text: string): string[] {
  const found: string[] = [];
  const lines = text.replace(/\\\r?\n/g, ' ').split('\n');
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('#') || t.startsWith('//')) continue;
    for (const m of t.matchAll(CLOUD))
      if (m[1] !== 'build' || !/(^|\s)--local(?![\w-])/.test(t)) found.push(t);
  }
  for (const m of text.matchAll(ARGV))
    if (m[1] !== 'build' || !/['"]--local['"]/.test(m[2])) found.push(m[0]);
  return found;
}

describe('no EAS cloud builds', () => {
  it.each([
    ['eas build --platform all --profile production --non-interactive --wait', 1],
    ['npx eas-cli build -p android \\\n  --profile production --wait', 1],
    ['OUT=$(npx eas-cli@latest build -p ios --json)', 1],
    ["run('eas', ['build', '--platform', 'ios'])", 1],
    ['eas build:resign --id x', 1],
    ['eas workflow:run build.yml', 1],
    ['eas build --platform android --profile production --local \\\n  --output a.aab', 0],
    ["run('eas', ['build', '--local', '-p', 'ios'])", 0],
    ['eas build:view "$ID" --json', 0],
    ["run('eas', ['build:list', '--json'])", 0],
    ['eas build:version:get -p android', 0],
    ['eas submit -p android --path a.aab', 0],
    ['# an EAS cloud build: eas build -p ios', 0],
    ['Upload these finished EAS builds instead of building', 0],
  ])('finds them: %s', (text, n) => {
    expect(cloudBuilds(text)).toHaveLength(n);
  });

  const scanned = [...files('.github/workflows'), ...files('scripts'), ...files('.githooks')];
  it.each(scanned)('%s starts none', (f) => {
    expect(cloudBuilds(fs.readFileSync(`${root}/${f}`, 'utf8'))).toEqual([]);
  });

  it('scans the release workflow and scripts', () => {
    expect(scanned).toEqual(
      expect.arrayContaining([
        '.github/workflows/release.yml',
        'scripts/release.sh',
        'scripts/ship-kind.mjs',
      ]),
    );
  });
});
