#!/usr/bin/env node
// The build number of the next store release, the same on both stores: one more than the highest
// either store has ever seen. Android versionCode and iOS CFBundleVersion are then this one number
// (release.yml's plan job, passed to both builds as SIDEKICK_BUILD_NUMBER; app.config.js).
//
//   Google Play: every versionCode on any track, and every bundle or APK ever uploaded
//     (Android Publisher API; edits.tracks.list, edits.bundles.list, edits.apks.list).
//   App Store Connect: every build's version, and every build upload's cfBundleVersion, the
//     uploads Apple refused included (they never become builds, but the number is used up).
//
// EAS's remote counters are not read: with appVersionSource "local" (eas.json) eas
// build:version:get refuses to run non-interactively, and those counters no longer number builds.
// A store that can't be read fails this script: the number is never guessed.
//
//   node scripts/next-build-number.mjs          prints the number; what each store has on stderr
//   node scripts/next-build-number.mjs --use N [--platform android|ios]
//     prints N if the store(s) it is for don't have it yet, else fails: re-running the platform
//     whose build failed keeps the first run's N, which the other store may already hold
//
// Keys, never printed: the Play service account as GOOGLE_SERVICE_ACCOUNT_JSON (the key itself),
// GOOGLE_SERVICE_ACCOUNT_KEY_PATH or ./google-service-account.json; the App Store Connect key as
// ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8 (or ASC_ENV_FILE; scripts/asc-api.mjs), or the sibling
// project's fastlane/.env.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Whole build numbers only ("17", 17); anything else (a dotted "1.0.3", junk) is left out. */
const whole = (v) => (/^\d+$/.test(String(v ?? '').trim()) ? Number(v) : null);

/**
 * One more than the highest number any source has seen. sources: { name: numbers[] | null };
 * null means the source could not be read, which throws. A source with no numbers counts as 0.
 */
export function nextBuildNumber(sources) {
  let max = 0;
  for (const [name, numbers] of Object.entries(sources)) {
    if (!Array.isArray(numbers)) throw new Error(`${name}: not read, so no build number`);
    for (const n of numbers.map(whole)) if (n !== null && n > max) max = n;
  }
  return max + 1;
}

/**
 * A build number given by hand (release.yml's build_number input): a positive whole number that no
 * source has seen yet. Same sources as nextBuildNumber; returns the number or throws.
 */
export function checkBuildNumber(given, sources) {
  const n = /^[1-9]\d*$/.test(String(given ?? '').trim()) ? Number(given) : null;
  if (n === null) throw new Error(`build number "${given}" is not a positive whole number`);
  for (const [name, numbers] of Object.entries(sources)) {
    if (!Array.isArray(numbers))
      throw new Error(`${name}: not read, so build number ${n} unchecked`);
    if (numbers.map(whole).includes(n)) throw new Error(`${name} already has build number ${n}`);
  }
  return n;
}

const highest = (numbers) =>
  numbers.map(whole).reduce((m, n) => (n !== null && n > m ? n : m), 0) || 'none';

// ---------- Google Play ----------
async function playCodes() {
  const { playEdits, playToken } = await import('./play-api.mjs');
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  let json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!json) {
    const file = [
      process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH,
      path.join(root, 'google-service-account.json'),
    ].find((f) => f && fs.existsSync(f));
    if (!file) throw new Error('Play: no service account key (GOOGLE_SERVICE_ACCOUNT_JSON)');
    json = fs.readFileSync(file, 'utf8');
  }
  const call = playEdits(await playToken(JSON.parse(json)));
  const edit = await call('POST');
  try {
    const [{ tracks = [] }, { bundles = [] }, { apks = [] }] = await Promise.all([
      call('GET', `/${edit.id}/tracks`),
      call('GET', `/${edit.id}/bundles`),
      call('GET', `/${edit.id}/apks`),
    ]);
    const onTracks = tracks.flatMap((t) => (t.releases ?? []).flatMap((r) => r.versionCodes ?? []));
    const uploaded = [...bundles, ...apks].map((b) => b.versionCode);
    return { onTracks, uploaded };
  } finally {
    await call('DELETE', `/${edit.id}`).catch(() => {});
  }
}

// ---------- App Store Connect ----------
async function appleNumbers() {
  if (!process.env.ASC_ENV_FILE && !process.env.ASC_KEY_ID) {
    const f = path.join(os.homedir(), 'pocket_animals/frontend/fastlane/.env');
    if (fs.existsSync(f)) process.env.ASC_ENV_FILE = f;
    else throw new Error('no App Store Connect key (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8)');
  }
  const { api, APP } = await import('./asc-api.mjs');
  // Every page (links.next is a full URL; the caller takes the path).
  const all = async (p) => {
    const out = [];
    for (let next = p; next;) {
      const r = await api('GET', next);
      out.push(...(r.data ?? []));
      next = r.links?.next ? new URL(r.links.next).pathname + new URL(r.links.next).search : null;
    }
    return out;
  };
  const [builds, uploads] = await Promise.all([
    all(`/v1/builds?filter[app]=${APP}&fields[builds]=version&limit=200`),
    all(`/v1/apps/${APP}/buildUploads?limit=200`),
  ]);
  return {
    builds: builds.map((b) => b.attributes?.version),
    uploads: uploads.map((u) => u.attributes?.cfBundleVersion),
  };
}

async function main() {
  const arg = (name) => {
    const at = process.argv.indexOf(name);
    return at > 0 ? (process.argv[at + 1] ?? '') : null;
  };
  const given = arg('--use');
  const platform = arg('--platform') ?? 'all';
  if (given !== null) {
    try {
      checkBuildNumber(given, {}); // a malformed number fails before any store is read
    } catch (e) {
      console.error(e.message);
      process.exit(1);
    }
  }
  const [play, apple] = await Promise.all([
    playCodes().catch((e) => {
      console.error(`Google Play not read: ${String(e.message ?? e).slice(0, 500)}`);
      return null;
    }),
    appleNumbers().catch((e) => {
      console.error(`App Store Connect not read: ${String(e.message ?? e).slice(0, 500)}`);
      return null;
    }),
  ]);
  // A given number for one platform only needs that platform's store; the next number needs both.
  const needPlay = !(given !== null && platform === 'ios');
  const needApple = !(given !== null && platform === 'android');
  if ((needPlay && !play) || (needApple && !apple)) process.exit(1);
  const sources = {
    'Play tracks': play?.onTracks ?? [],
    'Play uploads': play?.uploaded ?? [],
    'App Store builds': apple?.builds ?? [],
    'App Store build uploads': apple?.uploads ?? [],
  };
  // A given number is checked against the stores this run uploads to.
  const checked = Object.fromEntries(
    Object.entries(sources).filter(([name]) =>
      platform === 'android'
        ? name.startsWith('Play')
        : platform === 'ios'
          ? !name.startsWith('Play')
          : true,
    ),
  );
  let n;
  try {
    n = given !== null ? checkBuildNumber(given, checked) : nextBuildNumber(sources);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  console.error(
    `Google Play: ${play ? `highest versionCode ${highest([...play.onTracks, ...play.uploaded])} (${play.uploaded.length} uploads)` : 'not read'}. ` +
      `App Store Connect: ${apple ? `highest build ${highest([...apple.builds, ...apple.uploads])} (${apple.builds.length} builds, ${apple.uploads.length} uploads)` : 'not read'}. ` +
      `${given !== null ? 'Given' : 'Next'} build number: ${n}`,
  );
  console.log(n);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
