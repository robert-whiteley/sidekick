#!/usr/bin/env node
// Picks the app version (CFBundleShortVersionString / versionName) a store build uses: app.json's
// expo.version when it is higher than every App Store version Apple has approved or put live, else
// the next patch after the highest approved one. Apple closes a version's train once it is
// approved, so a build of it is refused after the whole build (ITMS-90062/90186, "train version X
// is closed"). A version only waiting for review or in preparation is fine: its build can still be
// replaced. release.yml's plan job runs this before the builds and passes the version to both as
// SIDEKICK_APP_VERSION (app.config.js), so a release never waits for someone to bump app.json.
// The version is not part of the native fingerprint (@expo/fingerprint skips ExpoConfigVersions),
// so EAS updates still match the build.
//
//   node scripts/app-version-check.mjs     prints the version to use on stdout, what App Store
//                                          Connect has on stderr; exit 1 only when it can't be read
//
// Key, never printed: ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8 (or ASC_ENV_FILE;
// scripts/asc-api.mjs), or the sibling project's fastlane/.env.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** App Store version states after approval: the version's train is closed (store-status.mjs). */
export const APPROVED = new Set([
  'READY_FOR_SALE',
  'PENDING_DEVELOPER_RELEASE',
  'PROCESSING_FOR_DISTRIBUTION',
  'PENDING_APPLE_RELEASE',
  'READY_FOR_DISTRIBUTION',
]);

const parse = (v) => {
  const s = String(v ?? '').trim();
  return /^\d+(\.\d+)*$/.test(s) ? s.split('.').map(Number) : null;
};

/** Compares dotted versions numerically ("1.0.10" > "1.0.9"; "1.1" = "1.1.0"). */
export function compareVersions(a, b) {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) throw new Error(`not a version: "${x ? b : a}"`);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** The version after v with its patch (third) number one higher: "1.0.4" -> "1.0.5". */
export function nextPatch(v) {
  const [major = 0, minor = 0, patch = 0] = parse(v) ?? [];
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * The version a store build uses. storeVersions: [{ versionString, appStoreState }]. Returns
 * { version, top }: version is app.json's when it is higher than every approved or live App Store
 * version, else nextPatch(the highest approved); top is that highest approved version (or null).
 * Throws only when app.json's version is not a version.
 */
export function pickAppVersion(version, storeVersions) {
  if (!parse(version)) throw new Error(`app.json version "${version}" is not a version`);
  const closed = storeVersions
    .filter((v) => APPROVED.has(v.appStoreState) && parse(v.versionString))
    .sort((a, b) => compareVersions(b.versionString, a.versionString));
  const top = closed[0]?.versionString ?? null;
  if (top && compareVersions(version, top) <= 0) return { version: nextPatch(top), top };
  return { version, top };
}

async function storeVersions() {
  if (!process.env.ASC_ENV_FILE && !process.env.ASC_KEY_ID) {
    const f = path.join(os.homedir(), 'pocket_animals/frontend/fastlane/.env');
    if (fs.existsSync(f)) process.env.ASC_ENV_FILE = f;
    else throw new Error('no App Store Connect key (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8)');
  }
  const { api, APP } = await import('./asc-api.mjs');
  const out = [];
  let next =
    `/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=200` +
    '&fields[appStoreVersions]=versionString,appStoreState';
  while (next) {
    const r = await api('GET', next);
    out.push(...(r.data ?? []).map((x) => x.attributes ?? {}));
    next = r.links?.next ? new URL(r.links.next).pathname + new URL(r.links.next).search : null;
  }
  return out;
}

async function main() {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const version = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo?.version;
  let versions;
  try {
    versions = await storeVersions();
  } catch (e) {
    console.error(`App Store Connect not read: ${String(e.message ?? e).slice(0, 500)}`);
    process.exit(1);
  }
  let picked;
  try {
    picked = pickAppVersion(version, versions);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  console.error(
    picked.version === version
      ? `App version ${version} (app.json): higher than the highest approved App Store version (${picked.top ?? 'none'}).`
      : `App version ${picked.version}: app.json's ${version} is not higher than the approved App Store version ${picked.top}, so the next patch is built.`,
  );
  console.log(picked.version);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
