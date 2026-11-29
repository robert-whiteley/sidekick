#!/usr/bin/env node
// Rolls a Play upload out: eas submit leaves it on its track as a draft (eas.json releaseStatus
// draft); this makes that release completed (all testers on the track get it). Android Publisher
// API: edits.insert, PUT tracks/<track> with the versionCode and status completed (the draft's
// name and release notes kept), edits.commit. Run by .github/workflows/play-rollout.yml.
//
//   GOOGLE_SERVICE_ACCOUNT_KEY_PATH=key.json node scripts/play-rollout.mjs <versionCode> [track]
//
// The key is never printed. Prints the track's releases before and after.
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import fs from 'node:fs';

const PACKAGE = 'app.ondevice.sidekick';
const [code, track = 'alpha'] = process.argv.slice(2);
if (!/^\d+$/.test(code ?? '')) {
  console.error('usage: play-rollout.mjs <versionCode> [track]');
  process.exit(2);
}

async function token(key) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const un =
    b64({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    b64({
      iss: key.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 600,
    });
  const assertion =
    un + '.' + crypto.sign('sha256', Buffer.from(un), key.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(20000),
  }).then((x) => x.json());
  if (!r.access_token) throw new Error('Play: no access token');
  return r.access_token;
}

const key = JSON.parse(fs.readFileSync(process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH, 'utf8'));
const auth = await token(key);
const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/edits`;
async function call(method, p = '', body) {
  const r = await fetch(base + p, {
    method,
    headers: {
      authorization: 'Bearer ' + auth,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await r.text();
  if (!r.ok)
    throw new Error(
      `Play ${method} ${p.split('/').slice(2).join('/') || 'edits'} ${r.status}: ${text.slice(0, 400)}`,
    );
  return text ? JSON.parse(text) : null;
}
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
