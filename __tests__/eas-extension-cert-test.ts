/**
 * scripts/eas-extension-cert.cjs: in the release build a new app extension (the widgets) is
 * signed with its app's distribution certificate the first time, as interactive `eas build` would
 * offer. Tested against a stand-in for eas-cli's SetUpDistributionCertificate.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { join } from 'path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { patch, install } = require('../scripts/eas-extension-cert.cjs') as {
  patch: (action: unknown, log?: (s: string) => void) => boolean;
  install: (program?: string, log?: (s: string) => void) => boolean;
};

type Cert = { id: string } | null;
type App = { projectName: string; bundleIdentifier: string; parentBundleIdentifier?: string };

/** What eas-cli does without a keyboard: the target's own certificate, or it gives up. */
function makeAction() {
  return class Action {
    constructor(
      public app: App,
      public distributionType = 'APP_STORE',
    ) {}
    async runNonInteractiveAsync(_ctx: unknown, current: Cert) {
      if (!current) throw new Error('Credentials are not set up.');
      return current;
    }
  };
}

const asked: App[] = [];
const ctx = (certs: Record<string, Cert>) => ({
  graphqlClient: {},
  ios: {
    getDistributionCertificateForAppAsync: async (_c: unknown, app: App) => {
      asked.push(app);
      return certs[app.bundleIdentifier] ?? null;
    },
  },
});

const app: App = { projectName: 'sidekick', bundleIdentifier: 'app.x' };
const widgets: App = { ...app, bundleIdentifier: 'app.x.widgets', parentBundleIdentifier: 'app.x' };

beforeEach(() => (asked.length = 0));

test('an extension with no certificate of its own gets its app’s', async () => {
  const Action = makeAction();
  const lines: string[] = [];
  expect(patch(Action, (s) => lines.push(s))).toBe(true);
  const cert = await new Action(widgets).runNonInteractiveAsync(
    ctx({ 'app.x': { id: 'A' } }),
    null,
  );
  expect(cert).toEqual({ id: 'A' });
  expect(asked).toEqual([{ projectName: 'sidekick', bundleIdentifier: 'app.x' }]);
  expect(lines.join()).toMatch(/app\.x\.widgets: signed with the certificate of app\.x/);
});

test('a target that has its certificate keeps it; nothing is looked up', async () => {
  const Action = makeAction();
  patch(Action, () => {});
  const c = ctx({ 'app.x': { id: 'A' } });
  expect(await new Action(widgets).runNonInteractiveAsync(c, { id: 'W' })).toEqual({ id: 'W' });
  expect(await new Action(app).runNonInteractiveAsync(c, { id: 'A' })).toEqual({ id: 'A' });
  expect(asked).toEqual([]);
});

test('the app itself without a certificate still stops, as does an extension whose app has none', async () => {
  const Action = makeAction();
  patch(Action, () => {});
  await expect(new Action(app).runNonInteractiveAsync(ctx({}), null)).rejects.toThrow(/not set up/);
  await expect(new Action(widgets).runNonInteractiveAsync(ctx({}), null)).rejects.toThrow(
    /not set up/,
  );
});

test('it finds eas-cli from the program being run, and says so when eas-cli has changed', () => {
  // Under node_modules, where jest leaves a file as it is (as eas-cli's own files are).
  const cache = join(__dirname, '..', 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  const root = mkdtempSync(join(cache, 'eas-'));
  const actions = join(root, 'build', 'credentials', 'ios', 'actions');
  mkdirSync(actions, { recursive: true });
  mkdirSync(join(root, 'bin'));
  writeFileSync(join(root, 'bin', 'run'), '');
  writeFileSync(
    join(actions, 'SetUpDistributionCertificate.js'),
    'class A { async runNonInteractiveAsync(c, x) { return x; } }\nexports.SetUpDistributionCertificate = A;\n',
  );
  expect(install(join(root, 'bin', 'run'), () => {})).toBe(true);

  const lines: string[] = [];
  const other = mkdtempSync(join(cache, 'eas-'));
  mkdirSync(join(other, 'bin'));
  writeFileSync(join(other, 'bin', 'run'), '');
  expect(install(join(other, 'bin', 'run'), (s) => lines.push(s))).toBe(false);
  expect(patch(class {}, () => {})).toBe(false);
  expect(lines.join()).toMatch(/eas-cli has changed/);
});
