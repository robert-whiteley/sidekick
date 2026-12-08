// Turns on, for the app's bundle ids on Apple's developer portal, the capabilities app.json's iOS
// entitlements need, and removes the provisioning profiles that predate them. EAS makes a new
// profile only when none exists; it reuses an old one that lacks a capability (the 1.0.3 build
// failed with "profile doesn't include the HealthKit capability", the 1.1.0 build with App Groups
// and HomeKit), and its App Store Connect key cannot turn capabilities on. So here: for each bundle
// id (the app, and the Share extension, which shares the app group), turn on what is missing, and
// when something was just turned on delete that bundle id's profiles; EAS then creates new ones.
//
// An App Group itself (group.app.ondevice.sidekick) cannot be made or attached to a bundle id with
// the API key; that is a click on developer.apple.com (docs/RELEASE-OWNER-STEPS.md). This says so
// when the build would still fail for want of it.
//
//   node scripts/asc-capabilities.mjs     (key: as scripts/asc-api.mjs; run by release.yml and
//                                          .github/workflows/apple-capabilities.yml)
import fs from 'node:fs';
import path from 'node:path';

import { api } from './asc-api.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ios = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo.ios;
// Entitlement -> Apple's capability type. Only the ones the app uses.
const TYPES = {
  'com.apple.developer.healthkit': 'HEALTHKIT',
  'com.apple.developer.homekit': 'HOMEKIT',
  'com.apple.security.application-groups': 'APP_GROUPS',
  'com.apple.developer.kernel.increased-memory-limit': 'INCREASED_MEMORY_LIMIT',
  'com.apple.developer.kernel.extended-virtual-addressing': 'EXTENDED_VIRTUAL_ADDRESSING',
};
const wanted = Object.keys(ios.entitlements ?? {})
  .map((e) => TYPES[e])
  .filter(Boolean);
// bundle id -> capabilities. The Share extension (targets/share) carries the same app group.
const targets = [
  [ios.bundleIdentifier, wanted],
  [`${ios.bundleIdentifier}.share`, ['APP_GROUPS']],
];

let failed = 0;
for (const [identifier, types] of targets) {
  const ids = await api(
    'GET',
    `/v1/bundleIds?filter[identifier]=${encodeURIComponent(identifier)}&limit=10`,
  );
  const bundle = ids.data.find((b) => b.attributes.identifier === identifier);
  if (!bundle) {
    console.log(`${identifier}: no such bundle id yet (EAS makes it on the first build)`);
    continue;
  }
  const have = new Set(
    (await api('GET', `/v1/bundleIds/${bundle.id}/bundleIdCapabilities`)).data.map(
      (c) => c.attributes.capabilityType,
    ),
  );
  let added = 0;
  for (const type of types) {
    if (have.has(type)) {
      console.log(`${identifier} ${type}: on`);
      continue;
    }
    try {
      await api('POST', '/v1/bundleIdCapabilities', {
        data: {
          type: 'bundleIdCapabilities',
          attributes: { capabilityType: type },
          relationships: { bundleId: { data: { type: 'bundleIds', id: bundle.id } } },
        },
      });
      added++;
      console.log(`${identifier} ${type}: turned on`);
    } catch (e) {
      failed++;
      console.log(`${identifier} ${type}: could not turn on: ${e.message}`);
    }
  }
  // Profiles made before a capability was on never get it; EAS only makes one when none exists.
  if (added || process.env.REFRESH_PROFILES === '1') {
    const profiles = (await api('GET', `/v1/bundleIds/${bundle.id}/profiles?limit=50`)).data;
    for (const p of profiles) {
      try {
        await api('DELETE', `/v1/profiles/${p.id}`);
        console.log(
          `${identifier}: deleted profile "${p.attributes.name}" (${p.attributes.profileType})`,
        );
      } catch (e) {
        failed++;
        console.log(`${identifier}: could not delete profile ${p.id}: ${e.message}`);
      }
    }
    if (!profiles.length) console.log(`${identifier}: no profiles to delete`);
  }
}
process.exit(failed ? 1 : 0);
