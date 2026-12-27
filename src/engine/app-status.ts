/**
 * Reads Sidekick's own status for a question about it (the help tool: "is my app up to date",
 * "how much memory is Sidekick using", "what permissions do you have"), and keeps a light
 * record of its memory use: one number a day, on the phone only. The lines for the model are
 * built in app-status-logic.ts. Every reading is guarded: what can't be read is left out or
 * said to be unknown.
 */
import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { CHANGELOG } from '@/content/changelog';
import type { AccessId } from '@/integrations/registry';
import { guideState } from './about-app';
import {
  addMemorySample,
  androidPermissions,
  type MemoryDay,
  type ModelRow,
  parseMemoryDays,
  permissionLines,
  resourceLines,
  screenLines,
  type StatusPart,
  statusPart,
  versionLines,
} from './app-status-logic';
import { isDownloaded } from './downloads';
import { inventoryLines, inventorySummary, downloadsRows } from './inventory-logic';
import { readInventory } from './inventory';
import { pageSettingLines } from './app-settings';
import { noticeEntry } from './shown';
import { screenWhere } from './shown-watch';
import { shown } from './shown-state';
import { notices } from './notices';
import { onScreen } from '@/ui/on-screen';
import { catalogModel } from './model-catalog';
import { lastRecord, recordLines } from './answer-record';
import {
  EMBEDDER_FILE,
  ERASE_FILE,
  MODEL_FILES,
  type ModelFile,
  OCR_FILES,
  PHOTO_SEG_FILE,
  PICTURE_FILES,
  UPSCALE_FILE,
} from './models';
import { KIND_LABELS, type StorageKind } from './storage';

const DAYS_KEY = 'app.memory.days';
const SAMPLE_EVERY_MS = 5 * 60_000;

function attempt<T>(f: () => T, or: T): T {
  try {
    return f();
  } catch {
    return or;
  }
}

function memoryDays(): MemoryDay[] {
  return attempt(() => parseMemoryDays(SidekickNative.kvGet(DAYS_KEY)), []);
}

/** One reading into the day's record; the kernel's own peak counter covers the time between. */
export function sampleMemory(now = Date.now()): void {
  try {
    const s = SidekickNative.appStatus?.();
    if (!s) return;
    const days = memoryDays();
    const next = addMemorySample(days, now, Math.max(s.rssBytes, s.peakRssBytes));
    if (next !== days) SidekickNative.kvSet(DAYS_KEY, JSON.stringify(next));
  } catch {
    // Not readable on this build: no record.
  }
}

/** Started with the app (src/app/index.tsx): a reading every five minutes while it runs. */
export function startMemorySampler(): () => void {
  sampleMemory();
  const timer = setInterval(() => sampleMemory(), SAMPLE_EVERY_MS);
  return () => clearInterval(timer);
}

const group = (label: string, files: ModelFile[], loaded?: boolean): ModelRow => ({
  label,
  bytes: files.reduce((n, f) => n + f.bytes, 0),
  installed: files.every((f) => attempt(() => isDownloaded(f), false)),
  loaded,
});

function modelRows(): ModelRow[] {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { activeChat } = require('./model-updates') as typeof import('./model-updates');
  const { requiredModelFiles } = require('./llm-candidates') as typeof import('./llm-candidates');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const chat = activeChat();
  const soc = attempt(() => SidekickNative.getDeviceInfo().soc, '');
  const rows = [
    group(
      `${catalogModel(chat.id).label} (the model that answers)`,
      requiredModelFiles(soc, chat),
      attempt(() => SidekickNative.llmIsLoaded(), false),
    ),
    group('memory search model', [EMBEDDER_FILE]),
    group('photo text reading', Object.values(OCR_FILES)),
  ];
  if (Platform.OS === 'android')
    rows.push(
      group('speech to text', [MODEL_FILES.speechToText]),
      group('speech to text, many languages', [MODEL_FILES.speechToTextMulti]),
      group('wake word and voice detection', [MODEL_FILES.vad, MODEL_FILES.wakeWord]),
      group('the Pocket voice', [MODEL_FILES.voice]),
      group('picture making', Object.values(PICTURE_FILES)),
      group('photo editing', [PHOTO_SEG_FILE, ERASE_FILE, UPSCALE_FILE]),
    );
  return rows;
}

async function versionPart(): Promise<string> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { storeState } = require('./store-update') as typeof import('./store-update');
  const { quickFixState } = require('./quick-fixes') as typeof import('./quick-fixes');
  const { getSettings } = require('./settings') as typeof import('./settings');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const version = Application.nativeApplicationVersion;
  const fix = attempt(quickFixState, { lastCheckAt: null, waiting: false });
  return statusPart(
    'version',
    versionLines(
      {
        os: Platform.OS === 'ios' ? 'ios' : 'android',
        version,
        build: Application.nativeBuildVersion,
        store: await storeState(),
        fixes: {
          enabled: attempt(() => Updates.isEnabled, false),
          wanted: attempt(() => getSettings().quickFixes, false),
          embedded: attempt(() => Updates.isEmbeddedLaunch, true),
          fixAt: attempt(() => Updates.createdAt?.getTime() ?? null, null),
          ...fix,
        },
        changelog: CHANGELOG.find((c) => c.version === version) ?? null,
        latest: CHANGELOG[0] ?? null,
      },
      Date.now(),
    ),
  );
}

/** The short downloads and space summary that rides along with the other help answers. Never throws. */
export async function downloadsSummary(): Promise<string | undefined> {
  return readInventory()
    .then(inventorySummary)
    .catch(() => undefined);
}

/** The phone_info tool's downloads part (inventory-logic.ts downloadsRows); undefined when not readable. */
export async function downloadsData(): Promise<string | undefined> {
  return readInventory()
    .then(downloadsRows)
    .catch(() => undefined);
}

async function resourcesPart(): Promise<string> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const monitor = require('./storage-monitor') as typeof import('./storage-monitor');
  /* eslint-enable @typescript-eslint/no-require-imports */
  sampleMemory();
  const s = attempt(() => SidekickNative.appStatus?.() ?? null, null);
  const usage = await monitor.measureUsageNow().catch(() => null);
  // What is downloaded, what could be, the free space and what can be freed: the same reading
  // as Settings › Storage (inventory.ts), so both say the same.
  const inventory = await readInventory()
    .then(inventoryLines)
    .catch(() => undefined);
  const ramMb = attempt(() => SidekickNative.getDeviceInfo().totalRamMb, 0);
  return statusPart(
    'resources',
    resourceLines({
      models: attempt(modelRows, []),
      storage: usage
        ? (Object.keys(usage) as StorageKind[]).map((k) => ({
            label: KIND_LABELS[k],
            bytes: usage[k],
          }))
        : [],
      disk: attempt(monitor.diskSpace, { free: 0, total: 0 }),
      memoryNow: s ? s.rssBytes : null,
      memoryPeak: s ? s.peakRssBytes : null,
      memoryDays: memoryDays(),
      phoneRam: ramMb > 0 ? ramMb * 1024 * 1024 : null,
      cpuMs: s && s.cpuMs >= 0 ? s.cpuMs : null,
      upMs: s && s.upMs > 0 ? s.upMs : null,
      update: attempt(updateLine, null),
      inventory,
    }),
  );
}

/** A model download in progress, waiting or failed, as the Models page shows it; null when none. */
function updateLine(): string | null {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { updateState } = require('./model-updates') as typeof import('./model-updates');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const u = updateState();
  const name = (id: string) => catalogModel(id as never).label;
  switch (u.phase) {
    case 'downloading':
      return `downloading ${name(u.target)}: ${Math.round(u.fraction * 100)}% (${u.text})`;
    case 'waiting':
      return `${name(u.target)} is waiting: ${u.why}`;
    case 'switching':
      return `switching to ${name(u.target)}`;
    case 'failed':
      return `${name(u.target)} failed: ${u.error}`;
    default:
      return null;
  }
}

const ACCESS_IDS: AccessId[] = [
  'calendar',
  'contacts',
  'contactsWrite',
  'reminders',
  'notifications',
  'usage',
  'dnd',
  'writeSettings',
  'assistant',
];

async function permissionsPart(): Promise<string> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const access = require('./access') as typeof import('./access');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const permissions = attempt(
    () =>
      androidPermissions(
        JSON.parse(SidekickNative.appStatus?.().permissions ?? '[]') as {
          name: string;
          granted: boolean;
        }[],
      ),
    [],
  );
  const seen = new Set(permissions.map((p) => p.name));
  for (const id of ACCESS_IDS) {
    const state = await access.accessState(id);
    if (state === 'unavailable') continue;
    const name = attempt(() => access.accessSetting(id).name.toLowerCase(), id as string);
    if (!seen.has(name)) permissions.push({ name, allowed: state === 'allowed' });
  }
  const g = guideState();
  const features = [
    { name: 'online lookup', on: g.online },
    { name: 'listening around you', on: g.listening },
    { name: 'the live camera', on: g.liveCamera },
    { name: 'spoken answers', on: g.speakAnswers },
    { name: 'searching the phone’s files and photos', on: g.phoneSearch },
    { name: 'remembering places', on: g.locationMemory },
    { name: 'reading the calendar', on: g.calendar },
    { name: 'reading messages', on: g.messages },
    { name: 'sending email', on: g.email },
    { name: 'smart home', on: !!g.smartHome },
  ];
  return statusPart('permissions', permissionLines({ permissions, features }));
}

function recentLines(): string[] {
  const lines = shown.recentLines();
  return lines.length ? lines : ['nothing: the app has shown no notes, cards or errors lately'];
}

function screenPart(): string {
  const path = onScreen.route;
  return statusPart(
    'screen',
    screenLines({
      where: screenWhere(path),
      values: pageSettingLines(path),
      pieces: onScreen.lines(),
      notes: notices.all.map((n) => `In the chat now: ${noticeEntry(n).text}`),
    }),
  );
}

/** The answer prompt's part for a question about Sidekick's own status. Never throws. */
export async function appStatusData(part: StatusPart): Promise<string> {
  try {
    if (part === 'version') return await versionPart();
    if (part === 'resources') return await resourcesPart();
    if (part === 'recent') return statusPart('recent', recentLines());
    if (part === 'screen') return screenPart();
    if (part === 'sources') return statusPart('sources', recordLines(lastRecord()));
    return await permissionsPart();
  } catch {
    return statusPart(part, ['Could not be read just now']);
  }
}
