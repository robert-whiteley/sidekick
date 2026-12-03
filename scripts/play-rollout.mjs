#!/usr/bin/env node
// Rolls a Play upload out: eas submit leaves it on its track as a draft (eas.json releaseStatus
// draft); this makes that release completed (all testers on the track get it). Android Publisher
// API: edits.insert, PUT tracks/<track> with the versionCode and status completed (the draft's
// name and release notes kept), edits.commit. Run by .github/workflows/play-rollout.yml.
//
//   GOOGLE_SERVICE_ACCOUNT_KEY_PATH=key.json node scripts/play-rollout.mjs <versionCode> [track]
//
// The key is never printed. Prints the track's releases before and after.
import fs from 'node:fs';

import { playEdits, playToken } from './play-api.mjs';

const [code, track = 'alpha'] = process.argv.slice(2);
if (!/^\d+$/.test(code ?? '')) {
  console.error('usage: play-rollout.mjs <versionCode> [track]');
  process.exit(2);
}

const key = JSON.parse(fs.readFileSync(process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH, 'utf8'));
const call = playEdits(await playToken(key));
const show = (t) =>
  (t.releases ?? []).map((r) => `${(r.versionCodes ?? []).join(',')} ${r.status}`).join('; ') ||
  'none';

const edit = await call('POST');
let committed = false;
try {
  const before = await call('GET', `/${edit.id}/tracks/${track}`);
  console.log(`${track} before: ${show(before)}`);
  const draft = (before.releases ?? []).find((r) => (r.versionCodes ?? []).includes(code));
  if (!draft) console.log(`No release with versionCode ${code} on ${track} yet; adding it.`);
  const release = {
    versionCodes: [code],
    status: 'completed',
    ...(draft?.name ? { name: draft.name } : {}),
    ...(draft?.releaseNotes ? { releaseNotes: draft.releaseNotes } : {}),
  };
  const after = await call('PUT', `/${edit.id}/tracks/${track}`, { track, releases: [release] });
  console.log(`${track} in the edit: ${show(after)}`);
  try {
    await call('POST', `/${edit.id}:commit`);
  } catch (e) {
    // An app with changes in review asks for this flag; the rollout itself needs no review.
    if (!/changesNotSentForReview/.test(String(e))) throw e;
    await call('POST', `/${edit.id}:commit?changesNotSentForReview=true`);
  }
  committed = true;
  console.log(`Committed: versionCode ${code} on ${track} is completed.`);
} finally {
  if (!committed) await call('DELETE', `/${edit.id}`).catch(() => {});
}
