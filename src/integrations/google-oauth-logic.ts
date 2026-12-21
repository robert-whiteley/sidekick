/**
 * Google sign-in on iPhone: OAuth 2.0 for installed apps with PKCE, the flow Google documents
 * for iOS clients (no client secret, a custom-scheme redirect, one scope at a time with
 * include_granted_scopes). Apple's sign-in sheet (ASWebAuthenticationSession, GoogleSignIn.swift)
 * shows Google's own page; this file only builds and reads the addresses and bodies. Every
 * request goes to Google's own hosts (accounts.google.com, oauth2.googleapis.com) and nowhere
 * else. Android uses Google Play services' Authorization API instead (GoogleAuth.kt).
 *
 * Pure; tested in __tests__/google-oauth-test.ts.
 */

export const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

const SUFFIX = '.apps.googleusercontent.com';

/** A client id as Google gives it: "<number>-<letters>.apps.googleusercontent.com". */
export function validClientId(id: unknown): id is string {
  return (
    typeof id === 'string' && /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(id.trim())
  );
}

/**
 * The redirect scheme of an iOS client: its id reversed, which Google gives on the client's page
 * as "iOS URL scheme" (com.googleusercontent.apps.<number>-<letters>).
 */
export function redirectScheme(clientId: string): string {
  return `com.googleusercontent.apps.${clientId.trim().slice(0, -SUFFIX.length)}`;
}

export const redirectUri = (clientId: string) => `${redirectScheme(clientId)}:/oauth2redirect`;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Base64url without padding (RFC 4648 §5), as PKCE wants. */
export function base64url(bytes: ArrayLike<number>): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) s += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) s += B64[n & 63];
  }
  return s;
}

/** Standard base64 (what the phone's SHA-256 gives) to base64url without padding. */
export const toBase64url = (b64: string) =>
  b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Google's sign-in page for one scope. [challenge]: base64url SHA-256 of the verifier. */
export function authUrl(o: {
  clientId: string;
  scope: string;
  state: string;
  challenge: string;
  hint?: string;
}): string {
  const q: [string, string][] = [
    ['client_id', o.clientId],
    ['redirect_uri', redirectUri(o.clientId)],
    ['response_type', 'code'],
    ['scope', o.scope],
    ['include_granted_scopes', 'true'],
    ['state', o.state],
    ['code_challenge', o.challenge],
    ['code_challenge_method', 'S256'],
  ];
  if (o.hint) q.push(['login_hint', o.hint]);
  return `${AUTH_URL}?${q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

/**
 * What came back to the redirect: the code, or Google's refusal. A state that differs from the
 * one sent (another request's answer, or a forged one) is refused.
 */
export function parseRedirect(
  url: string,
  clientId: string,
  state: string,
): { code: string } | { error: string } {
  const prefix = `${redirectScheme(clientId)}:`;
  if (!url.toLowerCase().startsWith(prefix.toLowerCase())) return { error: 'wrong redirect' };
  const query = url.split('?')[1]?.split('#')[0] ?? '';
  const p = new Map<string, string>();
  for (const part of query.split('&')) {
    if (!part) continue;
    const [k, v = ''] = part.split('=');
    p.set(decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' ')));
  }
  if (p.get('state') !== state) return { error: 'state mismatch' };
  const error = p.get('error');
  if (error) return { error };
  const code = p.get('code');
  return code ? { code } : { error: 'no code' };
}

const form = (fields: [string, string][]) =>
  fields.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

/** The token request body that swaps the code for tokens (no client secret: an iOS client). */
export const codeBody = (clientId: string, code: string, verifier: string) =>
  form([
    ['client_id', clientId],
    ['code', code],
    ['code_verifier', verifier],
    ['grant_type', 'authorization_code'],
    ['redirect_uri', redirectUri(clientId)],
  ]);

/** The token request body for a fresh access token from the saved refresh token. */
export const refreshBody = (clientId: string, refresh: string) =>
  form([
    ['client_id', clientId],
    ['refresh_token', refresh],
    ['grant_type', 'refresh_token'],
  ]);

export type Tokens = {
  access: string;
  /** When the access token stops working (ms), a minute early. */
  expiresAt: number;
  /** Only on the first exchange (and when Google rotates it). */
  refresh: string | null;
  /** The scopes Google granted, space-separated in its reply. */
  scopes: string[];
};

/** Google's token reply; null when it holds no access token. */
export function parseTokens(body: unknown, now: number): Tokens | null {
  const b = (body ?? {}) as {
    access_token?: unknown;
    expires_in?: unknown;
    refresh_token?: unknown;
    scope?: unknown;
  };
  if (typeof b.access_token !== 'string' || !b.access_token) return null;
  const secs = typeof b.expires_in === 'number' ? b.expires_in : Number(b.expires_in) || 3600;
  return {
    access: b.access_token,
    expiresAt: now + Math.max(0, secs - 60) * 1000,
    refresh: typeof b.refresh_token === 'string' && b.refresh_token ? b.refresh_token : null,
    scopes: typeof b.scope === 'string' ? b.scope.split(/\s+/).filter(Boolean) : [],
  };
}
