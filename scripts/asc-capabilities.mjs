// Turns on, for the app's bundle id on Apple's developer portal, the capabilities app.json's iOS
// entitlements need. EAS makes a new provisioning profile when the old one no longer matches
// (release.yml gives it the App Store Connect key), but it does not turn capabilities on itself:
// the 1.0.3 iOS build failed twice with "profile doesn't include the HealthKit capability".
//
//   node scripts/asc-capabilities.mjs     (key: as scripts/asc-api.mjs; run by release.yml)
import fs from 'node:fs';
import path from 'node:path';

import { api } from './asc-api.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ios = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo.ios;
// Entitlement -> Apple's capability type. Only the ones the app uses.
const TYPES = {
  'com.apple.developer.healthkit': 'HEALTHKIT',
  'com.apple.developer.kernel.increased-memory-limit': 'INCREASED_MEMORY_LIMIT',
  'com.apple.developer.kernel.extended-virtual-addressing': 'EXTENDED_VIRTUAL_ADDRESSING',
};
const wanted = Object.keys(ios.entitlements ?? {})
  .map((e) => TYPES[e])
  .filter(Boolean);

const ids = await api(
  'GET',
  `/v1/bundleIds?filter[identifier]=${encodeURIComponent(ios.bundleIdentifier)}&limit=5`,
);
const bundle = ids.data.find((b) => b.attributes.identifier === ios.bundleIdentifier);
if (!bundle) throw new Error(`bundle id ${ios.bundleIdentifier} not found`);
const have = new Set(
  (await api('GET', `/v1/bundleIds/${bundle.id}/bundleIdCapabilities?limit=200`)).data.map(
    (c) => c.attributes.capabilityType,
  ),
);
let failed = 0;
for (const type of wanted) {
  if (have.has(type)) {
    console.log(`${type}: on`);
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
    console.log(`${type}: turned on`);
  } catch (e) {
    failed++;
    console.log(`${type}: could not turn on: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
