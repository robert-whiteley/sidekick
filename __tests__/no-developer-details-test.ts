// Nothing the app sends or shows names a person: no GitHub account URLs, github.io sites or email
// addresses in src/, no name of the people who work on the repo (read from git: commit authors,
// the GitHub owner; a first name also in its short forms, "Sam" for "Samantha"), and every
// *USER_AGENT constant names the app only. Silent when fine.
declare const __dirname: string;
declare const process: { env: Record<string, string | undefined> };
const cp = jest.requireActual<{
  execFileSync: (c: string, a: string[], o: object) => string;
}>('child_process');
const fs = jest.requireActual<{
  readFileSync: (p: string, e: string) => string;
  readdirSync: (
    p: string,
    o: { withFileTypes: true },
  ) => { name: string; isDirectory: () => boolean }[];
}>('fs');
const root = `${__dirname}/..`;

const GITHUB_ACCOUNT = /github\.com\/[A-Za-z0-9-]+/g;
const GITHUB_IO = /[A-Za-z0-9-]+\.github\.io/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
// Third-party model files downloaded from their own projects' release pages (not the developer).
const THIRD_PARTY_DOWNLOAD = /github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/releases\/download\b/;
// The privacy policy and licence notices, generated from docs/ (store-facing; see ADR 0006).
const EXEMPT = ['src/content/legal.ts'];

function files(dir: string): string[] {
  return fs.readdirSync(`${root}/${dir}`, { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return files(p);
    return /\.(ts|tsx|js|json)$/.test(e.name) ? [p] : [];
  });
}

export function personalDetails(text: string): string[] {
  const found: string[] = [];
  for (const line of text.split('\n')) {
    const accounts = (line.match(GITHUB_ACCOUNT) ?? []).length;
    const downloads = (line.match(new RegExp(THIRD_PARTY_DOWNLOAD.source, 'g')) ?? []).length;
    if (accounts > downloads || GITHUB_IO.test(line) || EMAIL.test(line)) found.push(line.trim());
  }
  return found;
}

/** Output of a git command, or '' where git or the repo is not there. */
function git(args: string[]): string {
  try {
    return cp.execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  } catch {
    return '';
  }
}

/** The coding tool commits under this address. It is a tool, so its name is not a person's. */
const TOOL_EMAIL = 'noreply@anthropic.com';

/** Names and emails of the people in `git log --format=%ae%x09%an` output, without the tool. */
export function people(log: string): string[] {
  return log
    .split('\n')
    .map((l) => l.split('\t'))
    .filter(([email]) => email !== TOOL_EMAIL)
    .flatMap(([email, name]) => [name, email]);
}

/**
 * Who works on the repo, from git: every commit author's name and email, the remote's GitHub
 * owner, and CI's repository owner. Bots are left out.
 */
export function identities(): string[] {
  const remote = /github\.com[/:]([^/]+)\//.exec(git(['remote', 'get-url', 'origin']))?.[1];
  return [
    ...people(git(['log', '--format=%ae%x09%an'])),
    remote,
    process.env.GITHUB_REPOSITORY_OWNER,
  ].filter((x): x is string => !!x && !/\[bot\]|^github|^noreply/i.test(x));
}

/**
 * Words that would name one of those people, as a capitalised whole word: each part of a name
 * (3+ letters), and the first part's short forms too (3+ letters from its start: "Rob", "Robb").
 * An email's domain is not a name.
 */
export function nameWords(ids: string[]): string[] {
  const out = new Set<string>();
  const cap = (w: string) => w[0].toUpperCase() + w.slice(1).toLowerCase();
  for (const id of ids) {
    const parts = id
      .replace(/@.*$/, '')
      .split(/[^A-Za-z]+/)
      .filter((w) => w.length >= 3);
    parts.forEach((w) => out.add(cap(w)));
    const first = parts[0];
    if (first) for (let n = 3; n <= first.length; n++) out.add(cap(first.slice(0, n)));
  }
  return [...out];
}

/** Lines of `text` that hold one of `words` as a whole, capitalised word. */
export function namedLines(text: string, words: string[]): string[] {
  if (!words.length) return [];
  const re = new RegExp(`\\b(${words.join('|')})\\b`);
  return text
    .split('\n')
    .filter((l) => re.test(l))
    .map((l) => l.trim());
}

describe('no developer details in the app', () => {
  it('the patterns catch what they should', () => {
    expect(personalDetails("const UA = 'App (https://github.com/someone/app)';")).toHaveLength(1);
    expect(personalDetails('see https://someone.github.io/site')).toHaveLength(1);
    expect(personalDetails('mail me@example.com')).toHaveLength(1);
    expect(
      personalDetails("url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/x.tar'"),
    ).toHaveLength(0);
    expect(personalDetails("import x from '@/web/lookup';")).toHaveLength(0);
  });

  it('src/ has no GitHub account URLs, github.io sites or email addresses', () => {
    const hits = files('src')
      .filter((p) => !EXEMPT.includes(p))
      .flatMap((p) =>
        personalDetails(fs.readFileSync(`${root}/${p}`, 'utf8')).map((l) => `${p}: ${l}`),
      );
    expect(hits).toEqual([]);
  });

  it('the name check finds a first name, its short form and a surname, and nothing else', () => {
    const words = nameWords(['Samantha Example-Person', '123+sam-example@users.noreply.example']);
    expect(words).toEqual(expect.arrayContaining(['Sam', 'Samantha', 'Example', 'Person']));
    expect(namedLines('placeholder="e.g. call me Sam, metric units"', words)).toHaveLength(1);
    expect(namedLines('const sample = sameThing; // Samples', words)).toHaveLength(0);
    expect(nameWords(['dependabot[bot]'].filter((x) => !/\[bot\]/.test(x)))).toEqual([]);
  });

  it('the coding tool is not a person, but a person with the same name still is', () => {
    const tool = `${TOOL_EMAIL}\tClaude`;
    expect(people(tool)).toEqual([]);
    expect(people(`${tool}\nclaude@home.example\tClaude Example`)).toEqual([
      'Claude Example',
      'claude@home.example',
    ]);
  });

  it('src/ names none of the people who work on the repo', () => {
    const words = nameWords(identities());
    // Git is there in CI and in every checkout; an empty list would make this pass for nothing.
    expect(words.length).toBeGreaterThan(0);
    const hits = files('src')
      .filter((p) => !EXEMPT.includes(p))
      .flatMap((p) =>
        namedLines(fs.readFileSync(`${root}/${p}`, 'utf8'), words).map((l) => `${p}: ${l}`),
      );
    expect(hits).toEqual([]);
  });

  it('every *USER_AGENT constant names the app only', () => {
    const agents = files('src').flatMap((p) =>
      [
        ...fs
          .readFileSync(`${root}/${p}`, 'utf8')
          .matchAll(/export const (\w*USER_AGENT)\s*=\s*(['"`])(.*?)\2/gs),
      ].map((m) => ({ name: m[1], value: m[3] })),
    );
    expect(agents.length).toBeGreaterThanOrEqual(2);
    for (const a of agents) {
      expect({
        name: a.name,
        bad: /https?:|www\.|\.(com|org|io|net|ai)\b|@/.test(a.value),
      }).toEqual({
        name: a.name,
        bad: false,
      });
    }
  });
});
