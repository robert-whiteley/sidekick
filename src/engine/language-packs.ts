import { Directory } from 'expo-file-system';
import { AppState, Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { phoneLocale } from '@/i18n';
import { batteryState } from './battery';
import { currentTuning } from './device-profile';
import {
  allowMobileDataOnce,
  connection,
  downloadAll,
  DownloadCancelled,
  isDownloaded,
  wifiOnlyDownloads,
} from './downloads';
import { wantedSpeechModel } from './language';
import {
  buildPacks,
  isAutomatic,
  localeLanguage,
  mayAutoFetch,
  observe,
  offerText,
  type Pack,
  type FetchEnv,
  packOf,
  prefetchDecision,
  pruneQueue,
  type Queued,
  sameModel,
  type Sighting,
  sizeLine,
  storageUsed,
  travelOffer,
  type TravelOffer,
  whereAbout,
  whyWaits,
  deleteImpact,
  countryName,
} from './language-packs-logic';
import { interpreter, sttFilesFor, voiceState, openVoiceDownloads } from './interpreter';
import { INTERPRET_LANGUAGES, languageFromName, STT_DIRS, keptWith } from './interpreter-logic';
import { errorLabel } from './log';
import { notices } from './notices';
import { modelsDir } from './paths';
import { getSettings, updateSettings } from './settings';
import { formatBytes, spaceNeeded } from './storage';
import { currentSpace, StorageFullError } from './storage-guard';

/**
 * Language packs (language-packs-logic.ts has the idea): the list for Settings → Language packs,
 * fetching and deleting a pack, the one suggestion when the phone is in another country, and the
 * background fetch policy. Offline first: the country comes from the phone's own radio or time
 * zone, never from a place lookup; the only network use is the model download itself, from the
 * hosts the app already uses, on unmetered Wi-Fi unless the owner taps for mobile data.
 */

const QUEUE_KEY = 'packs.queue.v1';
const OFFERED_KEY = 'packs.offered.v1';
const SIGHTING_KEY = 'packs.sighting.v1';
const AUTO_KEY = 'packs.auto.v1';

function read<T>(key: string, fallback: T): T {
  try {
    const v = SidekickNative.kvGet(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
const write = (key: string, v: unknown) => SidekickNative.kvSet(key, JSON.stringify(v));

let packList: Pack[] | null = null;
/** Every language's pack (Android: its model files; iPhone: none, iOS has them built in). */
export function allPacks(): Pack[] {
  packList ??= buildPacks((l) =>
    sttFilesFor(l).map((f) => ({ name: f.name, bytes: f.bytes, unpackedCheck: f.unpackedCheck })),
  );
  return packList;
}

/** Tests: forget the memo (the platform may change between tests). */
export function resetPacks() {
  packList = null;
}

const android = () => Platform.OS === 'android';

/** Is [p]'s model on the phone? iPhone: does iOS hear the language on the phone itself. */
export function isInstalled(p: Pack): boolean {
  if (!android()) return SidekickNative.interpretCanHear?.(tagOf(p.code)) ?? false;
  return p.files.length > 0 && sttFilesFor(langOf(p.code)).every(isDownloaded);
}

const langOf = (code: string) => INTERPRET_LANGUAGES.find((l) => l.code === code)!;
const tagOf = (code: string) => langOf(code).tag;

/** What a pack's folder takes on the phone now, or null where it isn't there. */
function measured(p: Pack): number | null {
  if (!p.bundle) return null;
  try {
    const d = new Directory(`file://${modelsDir()}/${STT_DIRS[p.bundle]}`);
    return d.exists ? (d.size ?? null) : null;
  } catch {
    return null;
  }
}

/** Bytes the installed packs take, each model once. */
export function packsStorage(): number {
  if (!android()) return 0;
  return storageUsed(allPacks(), isInstalled, measured);
}

export type PackPhase = 'installed' | 'idle' | 'downloading' | 'waiting';

export type PackRow = {
  pack: Pack;
  phase: PackPhase;
  fraction: number;
  /** "154 MB, shared with Spanish, German". */
  size: string;
  /** What the installed model takes on the phone. */
  onDisk: number | null;
  /** Why it waits (Wi-Fi, charging, space), or null. */
  waitWhy: string | null;
  /** Why it can't be deleted now, or null. */
  inUse: string | null;
  /** On an iPhone: the language is heard on the phone; nothing to fetch. */
  builtIn: boolean;
  /** The Sidekick screen could be asked for a download. */
  downloadable: boolean;
};

type Live = { fraction: number; text: string; cancel: boolean };
const live = new Map<string, Live>();
const waitWhy = new Map<string, string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** The screen: called whenever a pack's state changes. */
export function onPacks(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

function inUseReason(p: Pack): string | null {
  if (!p.bundle || !android()) return null;
  if (p.bundle === 'parakeet-v3' && wantedSpeechModel() === 'parakeet-v3')
    return 'Listen uses it to understand other languages around you (turn that off to remove it).';
  const s = interpreter.get();
  if (s.active && sameModel(allPacks(), p.code).some((o) => o.code === s.theirs.code))
    return 'The interpreter is open with it; close the interpreter first.';
  return null;
}

/** Every language with its state, for the screen. */
export function packRows(): PackRow[] {
  const packs = allPacks();
  const queued = new Set(readQueue().map((q) => q.code));
  const seen = new Map<string, number | null>();
  return packs.map((p) => {
    const installed = isInstalled(p);
    const lv = sameModel(packs, p.code)
      .map((o) => live.get(o.code))
      .find(Boolean);
    const phase: PackPhase = installed
      ? 'installed'
      : lv
        ? 'downloading'
        : queued.has(p.code)
          ? 'waiting'
          : 'idle';
    let onDisk: number | null = null;
    if (installed && p.bundle) {
      if (!seen.has(p.bundle)) seen.set(p.bundle, measured(p));
      onDisk = seen.get(p.bundle) ?? null;
    }
    return {
      pack: p,
      phase,
      fraction: lv?.fraction ?? 0,
      size: android() ? sizeLine(p, formatBytes) : 'Built into iPhone',
      onDisk,
      waitWhy: phase === 'waiting' ? (waitWhy.get(p.code) ?? 'Waiting for Wi-Fi') : null,
      inUse: installed ? inUseReason(p) : null,
      builtIn: !android(),
      downloadable: android(),
    };
  });
}

// --- Queue ---

function readQueue(): Queued[] {
  return pruneQueue(read<Queued[]>(QUEUE_KEY, []), Date.now());
}
function saveQueue(q: Queued[]) {
  write(QUEUE_KEY, q);
  syncNative();
  changed();
}

/** How many fetches wait (the native side wakes the app for them: online-queue.ts). */
export const queuedPacks = () => readQueue().length;

function syncNative() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./online-queue') as typeof import('./online-queue')).syncOnlineNative();
  } catch {
    // Not loaded (tests): the next sync picks it up.
  }
}

/** What the phone is doing now, for the fetch policy. */
export async function fetchEnv(): Promise<FetchEnv> {
  const [net, bat] = await Promise.all([connection(), batteryState()]);
  const unmetered = SidekickNative.networkUnmetered?.() ?? net.wifi;
  return {
    online: net.online,
    unmetered: net.online && unmetered,
    charging: net.charging,
    batteryPct: bat.batteryLevel >= 0 ? Math.round(bat.batteryLevel * 100) : null,
    powerSaver: bat.lowPowerMode,
    freeBytes: currentSpace().free,
    reserveBytes: currentTuning().storageReserveGB * 1e9,
  };
}

const needBytes = (p: Pack) => spaceNeeded(p.files);

let running: Promise<void> | null = null;

/**
 * Fetches what is queued, as the policy allows: one pack at a time, each only when
 * prefetchDecision says so (what the owner asked for waits only for a network it may use and for
 * space). Safe to call as often as you like: from the app starting, a network change, the native
 * wake-ups and every half hour. A pack that can't go now stays queued with the reason.
 */
export function prefetchIfDue(): Promise<void> {
  running ??= (async () => {
    try {
      for (const q of readQueue()) {
        const p = packOf(allPacks(), q.code);
        if (!p || isInstalled(p)) {
          saveQueue(readQueue().filter((x) => x.code !== q.code));
          continue;
        }
        const d = prefetchDecision(await fetchEnv(), needBytes(p), {
          asked: !isAutomatic(q),
          mobileOk: q.mobileOk,
        });
        if (!d.go) {
          waitWhy.set(q.code, whyWaits(d.why));
          changed();
          continue;
        }
        await fetchPack(p, q);
      }
    } catch (e) {
      console.log(`[packs] fetch run failed: ${errorLabel(e)}`);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function fetchPack(p: Pack, q: Queued) {
  const entry: Live = { fraction: 0, text: '', cancel: false };
  live.set(p.code, entry);
  waitWhy.delete(p.code);
  changed();
  const lang = langOf(p.code);
  try {
    const files = sttFilesFor(lang).filter((f) => !isDownloaded(f));
    await downloadAll(
      files,
      (pr) => {
        entry.fraction = pr.bytes / Math.max(1, pr.total);
        entry.text = pr.text;
        changed();
      },
      !q.mobileOk,
      () => entry.cancel,
    );
    // The interpreter keeps this model (and applySpeechModel leaves a Parakeet v3 it keeps alone).
    const kept = getSettings().interpreterLanguages ?? [];
    const next = keptWith(kept, p.code);
    if (next !== kept) updateSettings({ interpreterLanguages: next });
    saveQueue(readQueue().filter((x) => x.code !== p.code));
    if (isAutomatic(q)) write(AUTO_KEY, [...read<string[]>(AUTO_KEY, []), p.code]);
    notices.post({
      key: `pack:${p.code}`,
      app: true,
      kind: 'info',
      text: `${p.name} is on your phone: interpreting works offline.`,
      href: '/settings/language-packs',
    });
    console.log(`[packs] ${p.bundle} fetched (${q.by})`);
  } catch (e) {
    if (e instanceof DownloadCancelled) {
      saveQueue(readQueue().filter((x) => x.code !== p.code));
    } else if (e instanceof StorageFullError) {
      saveQueue(readQueue().filter((x) => x.code !== p.code));
      notices.post({
        key: `pack:${p.code}`,
        app: true,
        kind: 'info',
        text: `${p.name} wasn't downloaded: ${e.message}`,
        href: '/storage',
      });
    } else {
      waitWhy.set(p.code, 'Will try again');
      console.log(`[packs] ${p.bundle} stopped: ${errorLabel(e)}`);
    }
  } finally {
    live.delete(p.code);
    changed();
  }
}

// --- Asking for a pack ---

export type PackRequest =
  | { kind: 'unknown' }
  | { kind: 'builtin' }
  | { kind: 'installed'; pack: Pack }
  | { kind: 'iphone'; pack: Pack }
  | { kind: 'started'; pack: Pack; wifi: boolean };

/**
 * The owner asks for a language's pack (the screen's Download, the chat, a card). It is queued and
 * fetched at once when the policy allows; on mobile data it waits for Wi-Fi (and a card offers to
 * use data) unless the mobile-data setting allows it.
 */
export async function requestPack(
  code: string,
  by: Queued['by'] = 'user',
  opts: { mobileOk?: boolean } = {},
): Promise<PackRequest> {
  if (code === 'en') return { kind: 'builtin' };
  const p = packOf(allPacks(), code);
  if (!p) return { kind: 'unknown' };
  if (!android()) return { kind: 'iphone', pack: p };
  if (isInstalled(p)) return { kind: 'installed', pack: p };
  const mobileOk = opts.mobileOk ?? !wifiOnlyDownloads();
  const q = readQueue().filter((x) => x.code !== code);
  saveQueue([...q, { code, at: Date.now(), by, mobileOk }]);
  const env = await fetchEnv();
  const wifi = env.unmetered;
  if (!wifi && !mobileOk) offerMobileData(p);
  void prefetchIfDue();
  return { kind: 'started', pack: p, wifi };
}

/** Wi-Fi isn't there: a card says so and offers the data (the owner decides, once). */
function offerMobileData(p: Pack) {
  notices.post(
    {
      key: `pack-data:${p.code}`,
      app: true,
      kind: 'decision',
      text: `${p.name} (${formatBytes(p.bytes)}) will download when you're on Wi-Fi. Use mobile data now instead?`,
      href: '/settings/language-packs',
      actions: [
        { label: 'Use mobile data', id: 'data' },
        { label: 'Wait for Wi-Fi', id: 'wait' },
      ],
    },
    (id) => {
      if (id !== 'data') return;
      allowMobileDataOnce();
      saveQueue(readQueue().map((x) => (x.code === p.code ? { ...x, mobileOk: true } : x)));
      void prefetchIfDue();
    },
  );
}

/** Stops a download or takes a language off the waiting list. */
export function cancelPack(code: string) {
  for (const o of sameModel(allPacks(), code)) {
    const l = live.get(o.code);
    if (l) l.cancel = true;
  }
  saveQueue(readQueue().filter((x) => x.code !== code));
}

/** Deleting a pack: what it takes away, or why it can't go. */
export function deletePlan(code: string): {
  ok: boolean;
  names: string[];
  bytes: number;
  why?: string;
} {
  const p = packOf(allPacks(), code);
  if (!p) return { ok: false, names: [], bytes: 0, why: 'There is no such pack.' };
  const why = inUseReason(p);
  const names = deleteImpact(allPacks(), code);
  return { ok: !why, names, bytes: measured(p) ?? 0, ...(why ? { why } : {}) };
}

/** Deletes a pack's model (and so every language that shares it); false when it can't go now. */
export function removePack(code: string): boolean {
  const p = packOf(allPacks(), code);
  if (!p?.bundle || !android() || inUseReason(p)) return false;
  const same = sameModel(allPacks(), code);
  for (const o of same) cancelPack(o.code);
  try {
    const d = new Directory(`file://${modelsDir()}/${STT_DIRS[p.bundle]}`);
    if (d.exists) d.delete();
    for (const f of p.files) SidekickNative.deleteFile(`${modelsDir()}/${f.name}.part`);
    for (const f of sttFilesFor(langOf(code)))
      SidekickNative.deleteFile(`${modelsDir()}/${f.name}`);
  } catch (e) {
    console.log(`[packs] delete failed: ${errorLabel(e)}`);
    return false;
  }
  const gone = new Set(same.map((o) => o.code));
  const kept = (getSettings().interpreterLanguages ?? []).filter((c) => !gone.has(c));
  updateSettings({ interpreterLanguages: kept });
  console.log(`[packs] ${p.bundle} deleted`);
  changed();
  return true;
}

/** The phone's own voice for a language (Android: Google's offline voice; not ours to fetch). */
export const packVoice = (code: string) => voiceState(langOf(code));
export { openVoiceDownloads };

// --- The chat tool ---

/**
 * "Download French" in the chat (the translate tool's `offline` flag): what Sidekick says. The
 * model named the language; this only looks the name up.
 */
export async function getPackByName(name: string): Promise<string> {
  const l = languageFromName(name);
  if (!l) return `I don't have an offline pack for ${name.trim() || 'that language'}.`;
  const r = await requestPack(l.code, 'chat');
  switch (r.kind) {
    case 'builtin':
      return 'English is already built in.';
    case 'unknown':
      return `I don't have an offline pack for ${l.name}.`;
    case 'installed':
      return `${r.pack.name} is already on your phone.`;
    case 'iphone':
      return `On iPhone, offline ${l.name} comes from iOS: add it in Settings → General → Keyboard → Dictation, and a voice under Accessibility → Spoken Content. Text translation needs nothing.`;
    case 'started':
      return r.wifi
        ? `Getting ${r.pack.name} (${formatBytes(r.pack.bytes)}). It downloads in the background and I'll say when it's ready.`
        : `${r.pack.name} (${formatBytes(r.pack.bytes)}) will download when you're on Wi-Fi, so it doesn't use your data. Say so on the card if you want it now.`;
  }
}

/**
 * A request the sorter took for a question was found to ask for a pack (decide.ts packLanguage):
 * not started on that, a card asks first ("Get Spanish (154 MB) for offline use?"). Download
 * does what "Download Spanish" does, on the same Wi-Fi rule.
 */
export function offerPack(name: string): string {
  const l = languageFromName(name);
  const p = l && packOf(allPacks(), l.code);
  if (!l || !p) return `I don't have an offline pack for ${name.trim() || 'that language'}.`;
  if (!android())
    return `Offline ${l.name} on iPhone comes from iOS: add it in Settings → General → Keyboard → Dictation. Text translation needs nothing.`;
  if (isInstalled(p)) return `${p.name} is already on your phone.`;
  const text = `Get ${p.name} (${formatBytes(p.bytes)}) for offline use?`;
  notices.post(
    {
      key: `pack-offer:${p.code}`,
      kind: 'decision',
      text,
      href: '/settings/language-packs',
      actions: [{ label: 'Download', id: 'get' }],
      at: Date.now(),
    },
    (id) => {
      if (id === 'get') void getPackByName(p.name).catch(() => {});
    },
  );
  return `${text} Tap Download on the card.`;
}

// --- Travel ---

/** The phone's own languages (language setting), to leave out of a suggestion. */
function ownLanguages(): string[] {
  const l = localeLanguage(phoneLocale());
  return l ? [l] : [];
}

function zone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

const mode = () => getSettings().languagePackPrefetch ?? 'auto';

/**
 * One look at where the phone is: from the mobile network's country (Android) or the time zone,
 * against the phone's own region. Cheap and offline; called as the app opens and every half hour.
 * [at] and [where] are for the tests.
 */
export function checkTravel(
  now = Date.now(),
  where?: {
    network: string | null;
    zone: string | null;
    locale: string | null;
    sim: string | null;
  },
): TravelOffer | null {
  if (mode() === 'off') return null;
  const w = whereAbout(
    where ?? {
      network: SidekickNative.networkCountry?.() ?? null,
      zone: zone(),
      locale: phoneLocale(),
      sim: SidekickNative.simCountry?.() ?? null,
    },
  );
  const sighting = observe(read<Sighting | null>(SIGHTING_KEY, null), w.here, now);
  write(SIGHTING_KEY, sighting);
  const offer = travelOffer({
    sighting,
    home: w.home,
    own: ownLanguages(),
    installed: (c) => {
      const p = packOf(allPacks(), c);
      return !!p && isInstalled(p);
    },
    offered: read<string[]>(OFFERED_KEY, []),
    now,
  });
  if (!offer) return null;
  write(OFFERED_KEY, [...read<string[]>(OFFERED_KEY, []), offer.code]);
  postOffer(offer);
  return offer;
}

function postOffer(o: TravelOffer) {
  const p = packOf(allPacks(), o.code);
  const key = `pack-offer:${o.code}`;
  if (!android() || !p) {
    // iPhone: nothing to download; say where the language comes from, once.
    if (SidekickNative.interpretCanHear?.(o.language.tag)) return;
    notices.post({
      key,
      app: true,
      kind: 'info',
      text: `You're in ${countryName(o.country)}. For offline ${o.language.name}, add its dictation and voice in iPhone Settings.`,
      href: '/settings/language-packs',
    });
    return;
  }
  const auto = mode() === 'auto' && mayAutoFetch(read<string[]>(AUTO_KEY, []));
  if (auto) {
    const q = readQueue().filter((x) => x.code !== o.code);
    saveQueue([...q, { code: o.code, at: Date.now(), by: 'travel' }]);
    void prefetchIfDue();
  }
  notices.post(
    {
      key,
      app: true,
      kind: 'decision',
      text: offerText(o, p.bytes, auto ? 'auto' : 'ask', formatBytes),
      href: '/settings/language-packs',
      actions: auto
        ? [{ label: 'Not now', id: 'no' }]
        : [
            { label: 'Download on Wi-Fi', id: 'yes' },
            { label: 'Not now', id: 'no' },
          ],
    },
    (id) => {
      if (id === 'yes') void requestPack(o.code, 'user', { mobileOk: false });
      else if (auto) cancelPack(o.code);
    },
  );
}

// --- Running ---

/**
 * Starts the travel check and the fetch: now, when the app comes to the front, and every half
 * hour. Returns a stop function. Called once the app is set up (app/index.tsx).
 */
export function startLanguagePacks(): () => void {
  const tick = () => {
    try {
      checkTravel();
    } catch (e) {
      console.log(`[packs] travel check failed: ${errorLabel(e)}`);
    }
    void prefetchIfDue();
  };
  tick();
  const timer = setInterval(tick, 30 * 60_000);
  const sub = AppState.addEventListener('change', (s) => s === 'active' && tick());
  return () => {
    clearInterval(timer);
    sub.remove();
  };
}

/** Emulator and bench checks: forgets what the travel check and the fetch list remembered. */
export function forgetTravelState() {
  for (const k of [SIGHTING_KEY, OFFERED_KEY, AUTO_KEY, QUEUE_KEY]) SidekickNative.kvSet(k, null);
  syncNative();
  changed();
}

/** Wakes from the network (online-queue.ts afterOnline): fetches what waits, on the policy. */
export async function afterNetwork(foreground: boolean) {
  if (!queuedPacks()) return;
  // In front: let the fetch run on its own; in the background the wake-up must hold the job.
  if (foreground) void prefetchIfDue();
  else await prefetchIfDue();
}
