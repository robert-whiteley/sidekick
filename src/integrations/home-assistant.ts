/**
 * The calls to the user's own Home Assistant box (opt-in: Settings → Connections → Smart home).
 * The only address this file can reach is the one the user typed there: every request is built
 * from that saved address by `apiUrl` and goes through `call` below, the file's one network
 * call (checked by __tests__/no-network-test.ts and __tests__/home-assistant-test.ts). What is
 * sent: the access token, and the command or the request for the device list. It goes to the
 * user's box on their own network and nowhere else; no cloud is involved.
 *
 * The address and token are kept in the phone's secure keystore (expo-secure-store), never in
 * the settings file, exports or backups, and never written to the log.
 */
import {
  apiUrl,
  type HaConfig,
  type HaProblem,
  type HaState,
  normaliseAddress,
  type ServiceCall,
} from './home-assistant-logic';
import { type Fetch as WebFetch, signedInFetch } from '@/web/net';

const KEY = 'sidekick.home-assistant';
const TIMEOUT_MS = 8000;

type Secure = {
  getItemAsync(k: string): Promise<string | null>;
  setItemAsync(k: string, v: string): Promise<void>;
  deleteItemAsync(k: string): Promise<void>;
};
let secure: Secure | null = null;
function keystore(): Secure {
  // Loaded on use: logic tests have no keystore.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  secure ??= require('expo-secure-store') as Secure;
  return secure;
}

type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<{ status: number; ok: boolean; json(): Promise<unknown> }>;
let send: Fetch | null = null;

/** Tests: an in-memory keystore and a fake server. */
export function setHomeAssistantDeps(deps: { secure?: Secure | null; send?: Fetch | null }) {
  if (deps.secure !== undefined) secure = deps.secure;
  if (deps.send !== undefined) send = deps.send;
  cached = undefined;
}

let cached: HaConfig | null | undefined;

/** The saved connection, or null when none was entered. */
export async function homeAssistantConfig(): Promise<HaConfig | null> {
  if (cached !== undefined) return cached;
  try {
    const raw = await keystore().getItemAsync(KEY);
    const o = raw ? (JSON.parse(raw) as Partial<HaConfig>) : null;
    const url = o?.url ? normaliseAddress(o.url) : null;
    cached = url && o?.token ? { url, token: o.token } : null;
  } catch {
    cached = null;
  }
  return cached;
}

/** Saves the address and token as typed; false when the address is not one. */
export async function saveHomeAssistant(address: string, token: string): Promise<boolean> {
  const url = normaliseAddress(address);
  if (!url || !token.trim()) return false;
  cached = { url, token: token.trim() };
  await keystore().setItemAsync(KEY, JSON.stringify(cached));
  return true;
}

export async function forgetHomeAssistant(): Promise<void> {
  cached = null;
  await keystore()
    .deleteItemAsync(KEY)
    .catch(() => {});
}

export class HaError extends Error {
  constructor(readonly kind: HaProblem) {
    // The kind only: never the address or the token.
    super(kind);
  }
}

/** The one network call: [path] under the user's own address, with their token. */
async function call(cfg: HaConfig, method: 'GET' | 'POST', path: string, body?: unknown) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let res: Awaited<ReturnType<Fetch>>;
  try {
    res = await signedInFetch(
      apiUrl(cfg.url, path),
      cfg.token,
      {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: abort.signal,
      },
      (send ?? undefined) as WebFetch | undefined,
    );
  } catch {
    throw new HaError('unreachable');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) throw new HaError('token');
  if (!res.ok) throw new HaError('refused');
  try {
    return await res.json();
  } catch {
    throw new HaError('not_ha');
  }
}

/** Whether the box answers at this address with this token (`GET /api/`). */
export async function checkHomeAssistant(cfg: HaConfig): Promise<HaProblem | null> {
  try {
    const r = (await call(cfg, 'GET', '')) as { message?: unknown } | null;
    return typeof r?.message === 'string' ? null : 'not_ha';
  } catch (e) {
    return e instanceof HaError ? e.kind : 'unreachable';
  }
}

/** Every entity with its state now (`GET /api/states`). */
export async function homeStates(cfg: HaConfig): Promise<HaState[]> {
  const r = await call(cfg, 'GET', 'states');
  if (!Array.isArray(r)) throw new HaError('not_ha');
  return r.filter(
    (s): s is HaState =>
      !!s &&
      typeof s.entity_id === 'string' &&
      s.entity_id.includes('.') &&
      typeof s.state === 'string',
  );
}

/** Runs a service (`POST /api/services/<domain>/<service>`). */
export async function callService(cfg: HaConfig, c: ServiceCall): Promise<void> {
  const ok = /^[a-z0-9_]+$/;
  if (!ok.test(c.domain) || !ok.test(c.service)) throw new HaError('refused');
  await call(cfg, 'POST', `services/${c.domain}/${c.service}`, c.data);
}
