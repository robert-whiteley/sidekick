// Google Play Android Publisher API access shared by play-rollout.mjs, store-status.mjs and
// next-build-number.mjs: an OAuth token for the Play service account (JWT bearer grant) and a
// caller for one app's edits. The key is never printed.
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';

export const PACKAGE = 'app.ondevice.sidekick';

/** An access token for the service account key (the parsed JSON key file). */
export async function playToken(key) {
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

/**
 * call(method, path, body) on .../applications/<PACKAGE>/edits<path>; throws with Play's error
 * text (never the token) when a call fails.
 */
export function playEdits(token, timeout = 30000) {
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/edits`;
  return async function call(method, p = '', body) {
    const r = await fetch(base + p, {
      method,
      headers: {
        authorization: 'Bearer ' + token,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
    const text = await r.text();
    if (!r.ok)
      throw new Error(
        `Play ${method} ${p.split('/').slice(2).join('/') || 'edits'} ${r.status}: ${text.slice(0, 400)}`,
      );
    return text ? JSON.parse(text) : null;
  };
}
