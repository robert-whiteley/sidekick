/**
 * Reads what Sidekick has downloaded and could download (inventory-logic.ts builds the list),
 * and deletes what is safe to delete. One reader for the help tool (app-status.ts) and for
 * Settings › Storage, so both say the same thing. Every reading is guarded: what the phone will
 * not say is left out.
 */
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { requestDelete } from './delete-confirm';
import { isDownloaded, modelPath } from './downloads';
import { buildInventory, type Inventory, type Item, type Readings } from './inventory-logic';
import { allPacks, isInstalled, packRows, removePack } from './language-packs';
import { requiredSpeechFiles } from './language';
import { availableModels, catalogModel } from './model-catalog';
import { activeChat } from './model-updates';
import { ERASE_FILE, MODEL_FILES, PHOTO_SEG_FILE, UPSCALE_FILE, type ModelFile } from './models';
import { deletePictureModel } from './picture';
import { requiredModelFiles } from './llm-candidates';
import { KIND_LABELS, type StorageKind, formatBytes } from './storage';
import { diskSpace, measureUsageNow, reserveBytes } from './storage-monitor';

function attempt<T>(f: () => T, or: T): T {
  try {
    return f();
  } catch {
    return or;
  }
}

/** The packs grouped by the model that serves them (one download, many languages). */
function languageGroups(): Readings['languages'] {
  if (Platform.OS !== 'android') return [];
  const groups = new Map<string, Readings['languages'][number]>();
  for (const row of packRows()) {
    const b = row.pack.bundle;
    if (!b) continue;
    const g = groups.get(b) ?? {
      names: [],
      bundle: b,
      downloadBytes: row.pack.bytes,
      diskBytes: row.onDisk,
      installed: row.phase === 'installed',
      inUse: row.inUse,
    };
    g.names.push(row.pack.name);
    groups.set(b, g);
  }
  return [...groups.values()];
}

/** What the phone has now, as the inventory: one read, a second or so (the sizes are measured). */
export async function readInventory(): Promise<Inventory> {
  const d = attempt(() => SidekickNative.getDeviceInfo(), null) ?? { soc: '', totalRamMb: 0 };
  const chat = activeChat();
  const cat = catalogModel(chat.id);
  const files = attempt(() => requiredModelFiles(d.soc, chat), [cat.generic]);
  const usage = await measureUsageNow().catch(() => null);
  const others = attempt(
    () =>
      availableModels(d)
        .filter((m) => m.id !== chat.id)
        .map((m) => ({
          label: m.label,
          bytes: m.generic.bytes,
          note: m.summary,
        })),
    [],
  );
  const r: Readings = {
    os: Platform.OS === 'ios' ? 'ios' : 'android',
    has: (f) => attempt(() => isDownloaded(f), false),
    chat: {
      label: cat.label,
      version: files.length > 1 ? 'the build made for this phone’s chip' : 'generic build',
      files,
      loaded: attempt(() => SidekickNative.llmIsLoaded(), false),
      others,
    },
    speechToText:
      attempt(
        () => requiredSpeechFiles().find((f) => f === MODEL_FILES.speechToTextMulti),
        undefined,
      ) ?? MODEL_FILES.speechToText,
    languages: languageGroups(),
    ...attempt(diskSpace, { free: 0, total: 0 }),
    reserve: attempt(reserveBytes, 0),
    usage: usage
      ? (Object.keys(usage) as StorageKind[]).map((k) => ({
          label: KIND_LABELS[k],
          bytes: usage[k],
        }))
      : [],
  };
  return buildInventory(r);
}

const PHOTO_TOOLS: Record<string, ModelFile> = {
  'photo-background': PHOTO_SEG_FILE,
  'photo-erase': ERASE_FILE,
  'photo-upscale': UPSCALE_FILE,
};

/** Deletes one download by its id; false when it is not a safe one or could not go. */
export async function deleteDownload(id: string): Promise<boolean> {
  try {
    if (id === 'pictures') {
      await deletePictureModel();
      return true;
    }
    const tool = PHOTO_TOOLS[id];
    if (tool) {
      SidekickNative.deleteFile(modelPath(tool));
      return !isDownloaded(tool);
    }
    if (id.startsWith('languages:')) {
      const bundle = id.slice('languages:'.length);
      const p = allPacks().find((x) => x.bundle === bundle && isInstalled(x));
      return p ? removePack(p.code) : false;
    }
  } catch {
    return false;
  }
  return false;
}

/** The delete confirmation for an item (Settings › Storage): what goes, what it costs, DELETE to go. */
export function askToDeleteDownload(item: Item, done: () => void) {
  requestDelete({
    title: `Delete ${item.label}?`,
    lines: [
      `${item.label} (${formatBytes(item.diskBytes ?? item.downloadBytes)}) is deleted from this phone.`,
      item.note
        ? `${item.note[0].toUpperCase()}${item.note.slice(1)}.`
        : 'It can be downloaded again.',
    ],
    run: async () => {
      await deleteDownload(item.id);
      done();
    },
  });
}
