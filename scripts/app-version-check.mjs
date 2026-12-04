#!/usr/bin/env node
// Fails when app.json's expo.version is not higher than every App Store version Apple has
// approved or put live. Apple closes a version's train once it is approved, so a build of it is
// refused after the whole build (ITMS-90062/90186, "train version X is closed"); release.yml's
// plan job runs this before any iOS build. A version only waiting for review or in preparation is
// fine: its build can still be replaced.
//
//   node scripts/app-version-check.mjs     prints what App Store Connect has on stderr; exit 1 if
//                                          app.json's version is not new enough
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
 * Checks that version is higher than every approved or live App Store version.
 * storeVersions: [{ versionString, appStoreState }]. Returns the highest approved version (or
 * null); throws, naming the command that makes the next version, when version is not higher.
 */
export function checkAppVersion(version, storeVersions) {
  if (!parse(version)) throw new Error(`app.json version "${version}" is not a version`);
  const closed = storeVersions
    .filter((v) => APPROVED.has(v.appStoreState) && parse(v.versionString))
    .sort((a, b) => compareVersions(b.versionString, a.versionString));
  const top = closed[0];
  if (top && compareVersions(version, top.versionString) <= 0) {
    const next = nextPatch(top.versionString);
    throw new Error(
      `app.json version ${version} is not higher than App Store version ${top.versionString} ` +
        `(${top.appStoreState}): Apple refuses builds of an approved version (ITMS-90062/90186). ` +
        `Run \`node scripts/changelog.mjs add ${next} notes.txt\` and commit it.`,
    );
  }
  return top?.versionString ?? null;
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
  try {
    const top = checkAppVersion(version, versions);
    console.error(
      `App version ${version}: higher than the highest approved App Store version (${top ?? 'none'}).`,
    );
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
