#!/usr/bin/env node
// Whether a release needs store builds or an EAS update is enough: the app's runtime version is a
// fingerprint of its native side (app.json runtimeVersion.policy "fingerprint"), so when this
// commit's fingerprint matches the newest finished store build's on both platforms, only
// JavaScript and assets changed and an update reaches the installed apps. Prints "update" or
// "build" (and why on stderr). Needs EXPO_TOKEN (eas build:list). Run by release.yml.
import { execFileSync } from 'node:child_process';

const run = (cmd, args) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 1 << 26,
  });

const why = [];
let same = true;
for (const platform of ['android', 'ios']) {
  const here = JSON.parse(
    run('npx', ['expo-updates', 'runtimeversion:resolve', '--platform', platform]),
  ).runtimeVersion;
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
  const store = builds[0]?.runtimeVersion;
  why.push(
    `${platform}: this commit ${here.slice(0, 12)}, newest store build ${String(store).slice(0, 12)}`,
  );
  if (!store || store !== here) same = false;
}
console.error(why.join('\n'));
console.log(same ? 'update' : 'build');
