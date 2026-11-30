#!/usr/bin/env node
// Downloads the universal APK Google Play made from an uploaded bundle, signed with Play's app
// signing key: the same signature as the app installed from Play, so
// `adb install -r -i com.android.vending <apk>` updates the test phone in place and keeps its data
// (owner's go-ahead, 30 Nov 2026); without -i Play locks the app (docs/PHONE-TASKS.md). Android Publisher API
// generatedapks.list / download. Run by .github/workflows/play-apk.yml.
//
//   GOOGLE_SERVICE_ACCOUNT_KEY_PATH=key.json node scripts/play-apk.mjs <versionCode> <out.apk>
//
// The key is never printed.
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import fs from 'node:fs';

const PACKAGE = 'app.ondevice.sidekick';
const [code, out = 'sidekick.apk'] = process.argv.slice(2);
if (!/^\d+$/.test(code ?? '')) {
  console.error('usage: play-apk.mjs <versionCode> [out.apk]');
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
const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/generatedApks/${code}`;

// Play makes the APKs a few minutes after the upload: wait up to 30 minutes.
let universal;
for (let i = 0; i < 60 && !universal; i++) {
  const r = await fetch(base, {
    headers: { authorization: 'Bearer ' + auth },
    signal: AbortSignal.timeout(30000),
  });
  const j = await r.json().catch(() => ({}));
  universal = j.generatedApks?.[0]?.generatedUniversalApk;
  if (!universal) {
    console.log(`versionCode ${code}: no universal APK yet (${r.status})`);
    await new Promise((res) => setTimeout(res, 30000));
  }
}
if (!universal) throw new Error(`no universal APK for versionCode ${code}`);
const r = await fetch(`${base}/downloads/${universal.downloadId}:download?alt=media`, {
  headers: { authorization: 'Bearer ' + auth },
  signal: AbortSignal.timeout(600000),
});
if (!r.ok) throw new Error(`download ${r.status}`);
fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
console.log(`versionCode ${code}: universal APK saved, ${fs.statSync(out).size} bytes`);
