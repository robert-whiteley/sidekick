/**
 * Google sign-in on iPhone: OAuth for installed apps with PKCE, one scope at a time, only to
 * Google's own hosts, nothing kept but the refresh token in the keychain; and the app stays whole
 * when no iPhone client is set up.
 */
import {
  authUrl,
  base64url,
  codeBody,
  parseRedirect,
  parseTokens,
  redirectScheme,
  redirectUri,
  refreshBody,
  toBase64url,
  validClientId,
} from '@/integrations/google-oauth-logic';
import {
  connectGoogleResult,
  forgetGoogle,
  googleConfigured,
  googleToken,
  iosClientId,
  SCOPES,
  setGoogleIosDeps,
} from '@/integrations/google';
import { setSwitch } from '@/integrations/prefs';
import { integrationAvailability } from '@/features/settings/connections-logic';
import { IPHONE } from '@/engine/platform-text';

const CLIENT = '589193178601-abc123def.apps.googleusercontent.com';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: { google: { iosClientId: '589193178601-abc123def.apps.googleusercontent.com' } },
    },
  },
}));
jest.mock('@/integrations/prefs', () => ({ setSwitch: jest.fn() }));

describe('the addresses and bodies (pure)', () => {
  it('builds the redirect from the client id, as Google shows it', () => {
    expect(validClientId(CLIENT)).toBe(true);
    expect(validClientId('abc')).toBe(false);
    expect(validClientId('')).toBe(false);
    expect(redirectScheme(CLIENT)).toBe('com.googleusercontent.apps.589193178601-abc123def');
    expect(redirectUri(CLIENT)).toBe(
      'com.googleusercontent.apps.589193178601-abc123def:/oauth2redirect',
    );
  });

  it("asks Google's own page for one scope, with PKCE and incremental consent", () => {
    const u = new URL(
      authUrl({ clientId: CLIENT, scope: SCOPES.gmail, state: 's1', challenge: 'c1' }),
    );
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      client_id: CLIENT,
      redirect_uri: redirectUri(CLIENT),
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/gmail.send',
      include_granted_scopes: 'true',
      state: 's1',
      code_challenge: 'c1',
      code_challenge_method: 'S256',
    });
  });

  it('reads the redirect, refusing another request’s answer', () => {
    const back = `${redirectScheme(CLIENT)}:/oauth2redirect?state=s1&code=4%2F0Ab&scope=x`;
    expect(parseRedirect(back, CLIENT, 's1')).toEqual({ code: '4/0Ab' });
    expect(parseRedirect(back, CLIENT, 's2')).toEqual({ error: 'state mismatch' });
    expect(
      parseRedirect(
        `${redirectScheme(CLIENT)}:/oauth2redirect?state=s1&error=access_denied`,
        CLIENT,
        's1',
      ),
    ).toEqual({ error: 'access_denied' });
    expect(parseRedirect('https://evil.example/?state=s1&code=x', CLIENT, 's1')).toEqual({
      error: 'wrong redirect',
    });
  });

  it('PKCE verifier and challenge are base64url without padding (RFC 7636 example)', () => {
    expect(base64url([0xfb, 0xff])).toBe('-_8');
    // RFC 7636 appendix B: the challenge of "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk".
    expect(toBase64url('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw+cM=')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('token bodies carry no client secret', () => {
    expect(codeBody(CLIENT, 'c', 'v')).toBe(
      `client_id=${encodeURIComponent(CLIENT)}&code=c&code_verifier=v&grant_type=authorization_code&redirect_uri=${encodeURIComponent(redirectUri(CLIENT))}`,
    );
    expect(refreshBody(CLIENT, 'r')).toBe(
      `client_id=${encodeURIComponent(CLIENT)}&refresh_token=r&grant_type=refresh_token`,
    );
    expect(codeBody(CLIENT, 'c', 'v')).not.toMatch(/secret/);
    expect(parseTokens({ access_token: 'a', expires_in: 3600, scope: 'x y' }, 0)).toEqual({
      access: 'a',
      expiresAt: 3_540_000,
      refresh: null,
      scopes: ['x', 'y'],
    });
    expect(parseTokens({ error: 'invalid_grant' }, 0)).toBeNull();
  });
});

describe('signing in on iPhone', () => {
  const kc = new Map<string, string>();
  const calls: { url: string; body: string }[] = [];
  let sheet: (url: string) => string;
  let reply: (body: string) => { ok: boolean; status: number; json: unknown };
  let now = 1_000_000;

  beforeEach(() => {
    kc.clear();
    calls.length = 0;
    now = 1_000_000;
    (setSwitch as jest.Mock).mockClear();
    sheet = (url) => {
      const state = new URL(url).searchParams.get('state');
      return `${redirectScheme(CLIENT)}:/oauth2redirect?state=${state}&code=CODE`;
    };
    reply = (body) =>
      body.includes('authorization_code')
        ? {
            ok: true,
            status: 200,
            json: {
              access_token: 'AT1',
              expires_in: 3600,
              refresh_token: 'RT1',
              scope: SCOPES.drive,
            },
          }
        : { ok: true, status: 200, json: { access_token: 'AT2', expires_in: 3600 } };
    setGoogleIosDeps({
      secure: {
        getItemAsync: async (k) => kc.get(k) ?? null,
        setItemAsync: async (k, v) => void kc.set(k, v),
        deleteItemAsync: async (k) => void kc.delete(k),
      },
      session: async (url) => sheet(url),
      random: (n) => new Uint8Array(n).fill(7),
      sha256b64: async () => 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw+cM=',
      fetch: (async (url: string, init: { body?: string }) => {
        calls.push({ url, body: String(init.body ?? '') });
        const r = reply(String(init.body ?? ''));
        return { ok: r.ok, status: r.status, json: async () => r.json };
      }) as never,
      now: () => now,
    });
  });
  afterAll(() => setGoogleIosDeps(null));

  it('is set up from the iPhone client id in app.json', () => {
    expect(iosClientId()).toBe(CLIENT);
    expect(googleConfigured()).toBe(true);
  });

  it('first time: Google’s page, then the code is swapped and only the refresh token is kept', async () => {
    expect(await googleToken('drive')).toBe('AT1');
    expect(calls.map((c) => c.url)).toEqual(['https://oauth2.googleapis.com/token']);
    expect(calls[0].body).toContain('code=CODE');
    expect(calls[0].body).toContain('code_verifier=');
    expect([...kc.entries()]).toEqual([['google.refresh.drive', 'RT1']]);
    // Within the hour: the same token, no request.
    expect(await googleToken('drive')).toBe('AT1');
    expect(calls).toHaveLength(1);
    // After it: a fresh one from the refresh token, without the page.
    now += 3_600_000;
    sheet = () => {
      throw new Error('the page should not open');
    };
    expect(await googleToken('drive')).toBe('AT2');
    expect(calls[1].body).toContain('grant_type=refresh_token');
  });

  it('closing the sheet or unticking the access leaves the switch off, in plain words', async () => {
    sheet = () => '';
    expect(await connectGoogleResult('gmail')).toEqual({
      ok: false,
      why: 'Google sign-in was cancelled, so it stays off.',
    });
    // Signed in, but the access itself was not ticked on Google's page.
    sheet = (url) =>
      `${redirectScheme(CLIENT)}:/oauth2redirect?state=${new URL(url).searchParams.get('state')}&code=CODE`;
    reply = () => ({
      ok: true,
      status: 200,
      json: { access_token: 'AT', expires_in: 3600, scope: 'openid' },
    });
    expect((await connectGoogleResult('gmail')).ok).toBe(false);
    expect(setSwitch).not.toHaveBeenCalled();
    expect(kc.size).toBe(0);
  });

  it('a revoked sign-in asks again', async () => {
    kc.set('google.refresh.tasks', 'OLD');
    reply = (body) =>
      body.includes('refresh_token=OLD')
        ? { ok: false, status: 400, json: { error: 'invalid_grant' } }
        : {
            ok: true,
            status: 200,
            json: {
              access_token: 'NEW',
              expires_in: 3600,
              refresh_token: 'RT',
              scope: SCOPES.tasks,
            },
          };
    expect(await googleToken('tasks')).toBe('NEW');
    expect(kc.get('google.refresh.tasks')).toBe('RT');
  });

  it('turning the switch off revokes at Google and forgets it', async () => {
    await googleToken('drive');
    await forgetGoogle('drive');
    expect(kc.size).toBe(0);
    expect(calls.at(-1)).toEqual({
      url: 'https://oauth2.googleapis.com/revoke',
      body: 'token=RT1',
    });
  });

  it('every request goes to Google', async () => {
    await googleToken('drive');
    await forgetGoogle('drive');
    for (const c of calls) expect(new URL(c.url).host).toBe('oauth2.googleapis.com');
  });
});

describe('Google connections on iPhone', () => {
  const email = { androidOnly: true, google: 'gmail' as const };
  it('are offered once sign-in can run, and say why not before', () => {
    expect(integrationAvailability(email, { platform: 'ios' }, true)).toEqual({ available: true });
    expect(integrationAvailability(email, { platform: 'ios' }, false).why).toBe(
      IPHONE.googleNotSetUp,
    );
    // Other Android-only connections stay Android-only.
    expect(
      integrationAvailability({ androidOnly: true }, { platform: 'ios' }, true).available,
    ).toBe(false);
  });
});
