#!/usr/bin/env node
// Whether a release needs store builds or an EAS update is enough: the app's runtime version is a
// fingerprint of its native side (app.json runtimeVersion.policy "fingerprint"), so when this
// commit's fingerprint matches the newest store build's on both platforms, only JavaScript and
// assets changed and an update reaches the installed apps. Prints "update" or "build" (and why on
// stderr). Run by release.yml.
//
// The store builds are made on GitHub's runners (eas build --local), which EAS never sees, so each
// release records the runtime version it uploaded as an artifact named
// store-runtime-<platform>-<runtime version> (release.yml); only its name is read, so it counts
// after the file itself has expired. Before the first such release, the newest finished EAS cloud
// build (eas build:list, needs EXPO_TOKEN) is the store build. Artifacts need GITHUB_TOKEN and
// GITHUB_REPOSITORY (set in Actions); without them a store build is always made.
import { execFileSync } from 'node:child_process';

const run = (cmd, args) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 1 << 26,
  });

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY;
async function gh(path) {
  const r = await fetch(`https://api.github.com/repos/${GITHUB_REPOSITORY}/${path}`, {
    headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
  });
  if (!r.ok) throw new Error(`GitHub ${path}: ${r.status}`);
  return r.json();
}

// Newest recorded store runtime per platform, from release.yml's runs (newest first). undefined:
// no release has recorded one yet; null: the runs could not be read.
async function recorded() {
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) return { android: null, ios: null };
  const found = {};
  try {
    const { workflow_runs: runs } = await gh(
      'actions/workflows/release.yml/runs?status=completed&per_page=30',
    );
    for (const r of runs) {
      const { artifacts } = await gh(`actions/runs/${r.id}/artifacts?per_page=100`);
      for (const a of artifacts) {
        const m = /^store-runtime-(android|ios)-(.+)$/.exec(a.name);
        if (m && !(m[1] in found)) found[m[1]] = m[2];
      }
      if (found.android && found.ios) break;
    }
  } catch (e) {
    console.error(`release runs: ${e.message}`);
    return { android: null, ios: null };
  }
  return found;
}

function newestCloudBuild(platform) {
  const builds = JSON.parse(
    run('eas', [
      'build:list',
      '--platform',
      platform,
      '--profile',
      'production',
      '--status',
      'finished',
      '--limit',
      '1',
      '--json',
      '--non-interactive',
    ]),
  );
  return builds[0]?.runtimeVersion;
}

const why = [];
let same = true;
const stores = await recorded();
for (const platform of ['android', 'ios']) {
  const here = JSON.parse(
    run('npx', ['expo-updates', 'runtimeversion:resolve', '--platform', platform]),
  ).runtimeVersion;
  let store = stores[platform];
  let from = 'release run';
  if (store === undefined) {
    store = newestCloudBuild(platform);
    from = 'EAS cloud build';
  }
  why.push(
    `${platform}: this commit ${here.slice(0, 12)}, newest store build ${String(store).slice(0, 12)} (${from})`,
  );
  if (!store || store !== here) same = false;
}
console.error(why.join('\n'));
console.log(same ? 'update' : 'build');
