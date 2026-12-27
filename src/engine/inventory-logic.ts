/**
 * What Sidekick has downloaded and what it could download: one list for the help tool ("what
 * have you downloaded?", "how much space are you using?", "can I free space?", "what else can I
 * download?") and for Settings › Storage. Pure; tested in __tests__/inventory-test.ts. The
 * readings (which files are on the phone, the free space, the language packs) come from
 * inventory.ts, so both places say the same thing from the same facts.
 *
 * What counts as "safe to delete" is decided here, once: the files Sidekick cannot work without
 * are kept; what it fetches again by itself is not offered for deletion (it would only come
 * back); what the owner chose to download, or that downloads on first use, can go.
 */
import {
  EMBEDDER_FILE,
  ERASE_FILE,
  FAST_EMBED_FILES,
  isArchive,
  MODEL_FILES,
  OCR_FILES,
  PHOTO_SEG_FILE,
  PICTURE_FILES,
  UPSCALE_FILE,
  type ModelFile,
} from './models';
import { bytesText } from './app-status-logic';

/** Bytes an archive takes unpacked, relative to its download (language-packs-logic UNPACK_FACTOR). */
const UNPACKED = 1.35;

/** The size a file takes on the phone: as downloaded, or unpacked for an archive. */
export const diskSize = (f: { bytes: number; unpackedCheck?: string; parts?: unknown[] }) =>
  Math.round(isArchive(f) ? f.bytes * UNPACKED : f.bytes);

export type Group =
  'chat' | 'memory' | 'camera' | 'speech' | 'voice' | 'pictures' | 'photo-tools' | 'languages';

export type Item = {
  /** Stable id, also what a delete action names. */
  id: string;
  group: Group;
  /** "Gemma 4 E2B", "German and French". */
  label: string;
  /** What it is for, in plain words. */
  does: string;
  /** Which build: the model's own name and version, or null when it has none worth saying. */
  version: string | null;
  /** Bytes to download (all its files). */
  downloadBytes: number;
  /** Bytes it takes on the phone now (null when not installed). */
  diskBytes: number | null;
  installed: boolean;
  /** In memory right now. */
  loaded?: boolean;
  /** Sidekick cannot work without it (or the part it serves). */
  needed: boolean;
  /** When not installed: how it gets onto the phone. */
  how: string | null;
  /** Where in Settings it is managed, or null. */
  where: string | null;
  /** May be deleted from the Storage page without harm (it can be downloaded again). */
  deletable: boolean;
  /** Why it is kept, or what deleting costs. */
  note: string | null;
};

export type Inventory = {
  os: 'android' | 'ios';
  items: Item[];
  free: number;
  total: number;
  /** Space always left free for the phone. */
  reserve: number;
  /** Bytes Sidekick's own data takes, by kind ("Video", "AI models"…). */
  usage: { label: string; bytes: number }[];
};

/** What inventory.ts reads from the phone. */
export type Readings = {
  os: 'android' | 'ios';
  has: (f: ModelFile) => boolean;
  chat: {
    label: string;
    version: string;
    files: ModelFile[];
    loaded: boolean;
    /** Other chat models this phone could run, not downloaded. */
    others: { label: string; bytes: number; note: string }[];
  };
  /** The speech-to-text file in use (English or many languages). */
  speechToText: ModelFile;
  /** Language packs by shared model: the languages it serves and its state. */
  languages: {
    names: string[];
    bundle: string;
    downloadBytes: number;
    diskBytes: number | null;
    installed: boolean;
    inUse: string | null;
  }[];
  free: number;
  total: number;
  reserve: number;
  usage: { label: string; bytes: number }[];
};

const sum = (files: { bytes: number }[]) => files.reduce((n, f) => n + f.bytes, 0);
const there = (r: Readings, files: ModelFile[]) => files.length > 0 && files.every(r.has);
const onDisk = (files: ModelFile[]) => files.reduce((n, f) => n + diskSize(f), 0);

function one(
  r: Readings,
  i: Omit<Item, 'downloadBytes' | 'diskBytes' | 'installed'> & { files: ModelFile[] },
): Item {
  const { files, ...rest } = i;
  const installed = there(r, files);
  return {
    ...rest,
    downloadBytes: sum(files),
    diskBytes: installed ? onDisk(files) : null,
    installed,
  };
}

/** Every download Sidekick knows of on this phone: what is there, and what could be. */
export function buildInventory(r: Readings): Inventory {
  const ios = r.os === 'ios';
  const items: Item[] = [];
  items.push({
    id: 'chat',
    group: 'chat',
    label: r.chat.label,
    does: 'the model that answers',
    version: r.chat.version,
    downloadBytes: sum(r.chat.files),
    diskBytes: there(r, r.chat.files) ? onDisk(r.chat.files) : null,
    installed: there(r, r.chat.files),
    loaded: r.chat.loaded,
    needed: true,
    how: 'downloaded when Sidekick is first set up',
    where: 'Settings › Assistant › Model',
    deletable: false,
    note: 'Sidekick cannot answer without it',
  });
  for (const o of r.chat.others)
    items.push({
      id: `chat:${o.label}`,
      group: 'chat',
      label: o.label,
      does: 'another model that answers',
      version: null,
      downloadBytes: o.bytes,
      diskBytes: null,
      installed: false,
      needed: false,
      how: 'chosen in Settings; downloaded on Wi-Fi',
      where: 'Settings › Assistant › Model',
      deletable: false,
      note: o.note,
    });
  items.push(
    one(r, {
      id: 'memory-search',
      group: 'memory',
      label: 'memory search model',
      does: 'finds memories and photos by meaning',
      version: 'EmbeddingGemma 2, text and vision',
      needed: true,
      how: 'downloaded when Sidekick is first set up',
      where: null,
      deletable: false,
      note: 'searching by meaning stops without it',
      files: [EMBEDDER_FILE],
    }),
  );
  if (!ios) {
    items.push(
      one(r, {
        id: 'photo-text',
        group: 'camera',
        label: 'photo text reading',
        does: 'reads the words in photos and camera frames',
        version: 'PP-OCRv6 small',
        needed: true,
        how: 'downloaded when Sidekick is first set up',
        where: null,
        deletable: false,
        note: 'reading text in photos stops without it',
        files: Object.values(OCR_FILES),
      }),
      one(r, {
        id: 'frame-search',
        group: 'camera',
        label: 'fast camera search',
        does: 'finds things in what the camera saw, quickly',
        version: 'TinyCLIP 39M',
        needed: false,
        how: 'downloaded by itself on Wi-Fi',
        where: null,
        deletable: false,
        note: 'it downloads again by itself, so deleting it would not free space for long',
        files: Object.values(FAST_EMBED_FILES),
      }),
      one(r, {
        id: 'speech',
        group: 'speech',
        label: 'speech to text',
        does: 'hears what you say',
        version:
          r.speechToText === MODEL_FILES.speechToTextMulti
            ? 'Parakeet TDT 0.6B v3 (25 languages)'
            : 'Parakeet TDT 0.6B v2 (English)',
        needed: true,
        how: 'downloaded when Sidekick is first set up',
        where: null,
        deletable: false,
        note: 'listening stops without it',
        files: [r.speechToText],
      }),
      one(r, {
        id: 'voice-detection',
        group: 'speech',
        label: 'wake word, voice detection and who is speaking',
        does: 'notices "Hey Sidekick", when someone speaks, and whose voice it is',
        version: 'Silero VAD 6.2.3, keyword spotter 3.3M, 3D-Speaker CAM++',
        needed: true,
        how: 'downloaded when Sidekick is first set up',
        where: null,
        deletable: false,
        note: 'listening stops without them',
        files: [MODEL_FILES.vad, MODEL_FILES.wakeWord, MODEL_FILES.voiceprint],
      }),
      one(r, {
        id: 'voice',
        group: 'voice',
        label: 'Sidekick’s own voice',
        does: 'speaks answers (the phone’s voice speaks until it is there)',
        version: 'Pocket TTS 100M',
        needed: false,
        how: 'downloaded by itself on Wi-Fi',
        where: null,
        deletable: false,
        note: 'it downloads again by itself',
        files: [MODEL_FILES.voice],
      }),
      one(r, {
        id: 'turn-end',
        group: 'speech',
        label: 'end-of-turn detection',
        does: 'tells when you have finished speaking',
        version: 'Smart Turn 3.2',
        needed: false,
        how: 'downloaded by itself on Wi-Fi',
        where: null,
        deletable: false,
        note: 'it downloads again by itself',
        files: [MODEL_FILES.smartTurn],
      }),
      one(r, {
        id: 'pictures',
        group: 'pictures',
        label: 'picture making',
        does: 'draws pictures you ask for',
        version: 'SDXS-512 (8-bit) with TAESD',
        needed: false,
        how: 'you download it after agreeing to its terms',
        where: 'Settings › Assistant › Make pictures',
        deletable: true,
        note: 'pictures already made stay; downloading it again takes a while',
        files: Object.values(PICTURE_FILES),
      }),
    );
    const tool = (id: string, label: string, does: string, version: string, f: ModelFile) =>
      one(r, {
        id,
        group: 'photo-tools',
        label,
        does,
        version,
        needed: false,
        how: 'downloaded the first time you use it',
        where: null,
        deletable: true,
        note: 'downloads again the next time you use it',
        files: [f],
      });
    items.push(
      tool(
        'photo-background',
        'photo background tool',
        'cuts out or changes a photo’s background',
        'U²-Netp',
        PHOTO_SEG_FILE,
      ),
      tool(
        'photo-erase',
        'photo erase tool',
        'erases an object from a photo',
        'MI-GAN',
        ERASE_FILE,
      ),
      tool(
        'photo-upscale',
        'photo upscale tool',
        'makes a photo larger and sharper',
        'Real-ESRGAN x4 v3',
        UPSCALE_FILE,
      ),
    );
    // The many-language speech model is the speech item when the phone's language needs it.
    const multi = r.speechToText === MODEL_FILES.speechToTextMulti;
    for (const l of r.languages.filter((x) => !(multi && x.bundle === 'parakeet-v3')))
      items.push({
        id: `languages:${l.bundle}`,
        group: 'languages',
        label: l.names.join(', '),
        does: 'hears these languages for the interpreter',
        version: l.bundle,
        downloadBytes: l.downloadBytes,
        diskBytes: l.installed ? l.diskBytes : null,
        installed: l.installed,
        needed: false,
        how: 'you download a language pack',
        where: 'Settings › Assistant › Language packs',
        deletable: l.installed && !l.inUse,
        note: l.inUse ?? (l.installed ? 'one model serves all of these languages' : null),
      });
  }
  return { os: r.os, items, free: r.free, total: r.total, reserve: r.reserve, usage: r.usage };
}

const sizeOf = (i: Item) => bytesText(i.diskBytes ?? i.downloadBytes);

/** One downloaded item as a line: what it is, its size on the phone, version, and a note. */
export function itemLine(i: Item): string {
  const bits = [`${i.label} (${i.does}) ${sizeOf(i)}`];
  if (i.version) bits.push(`version ${i.version}`);
  if (i.loaded) bits.push('loaded in memory now');
  return bits.join(', ');
}

/** The downloaded part: what is on the phone, with sizes and versions. */
export function downloadedLines(inv: Inventory): string[] {
  const have = inv.items.filter((i) => i.installed);
  const lines = [
    have.length
      ? `Downloaded (${have.length} ${have.length === 1 ? 'item' : 'items'}, about ${bytesText(have.reduce((n, i) => n + (i.diskBytes ?? 0), 0))} on the phone): ${have.map(itemLine).join('; ')}`
      : 'Downloaded: nothing yet',
  ];
  return lines;
}

/** What could still be downloaded, with its size and how it gets onto the phone. */
export function availableLines(inv: Inventory): string[] {
  const left = inv.items.filter((i) => !i.installed);
  if (!left.length)
    return ['Not downloaded: nothing left; every download Sidekick offers is on the phone'];
  const line = (i: Item) =>
    `${i.label} (${i.does}) ${bytesText(i.downloadBytes)}${i.version ? `, version ${i.version}` : ''}: ${i.how ?? 'on request'}${i.where ? ` (${i.where})` : ''}${i.note && !i.how ? ` (${i.note})` : ''}`;
  const langs = left.filter((i) => i.group === 'languages');
  const other = left.filter((i) => i.group !== 'languages');
  const out = [`Could be downloaded: ${other.map(line).join('; ') || 'nothing else'}`];
  if (langs.length)
    out.push(
      `Language packs not downloaded (${langs.length} ${langs.length === 1 ? 'model' : 'models'}): ${langs.map((i) => `${i.label} ${bytesText(i.downloadBytes)}`).join('; ')}; Settings › Assistant › Language packs`,
    );
  return out;
}

/** What can be freed: downloads that are safe to delete, and the data kinds with their keep periods. */
export function freeLines(inv: Inventory): string[] {
  const out: string[] = [];
  const can = inv.items.filter((i) => i.installed && i.deletable);
  out.push(
    can.length
      ? `Safe to delete in Settings › Storage (it can be downloaded again): ${can.map((i) => `${i.label} ${bytesText(i.diskBytes ?? i.downloadBytes)}${i.note ? ` (${i.note})` : ''}`).join('; ')}`
      : 'Safe to delete in Settings › Storage: no download can be deleted now',
  );
  const kept = inv.items.filter((i) => i.installed && !i.deletable);
  if (kept.length)
    out.push(
      `Kept because Sidekick needs them or fetches them again: ${kept.map((i) => `${i.label} (${i.note ?? 'in use'})`).join('; ')}`,
    );
  const data = inv.usage.filter((u) => u.bytes > 0 && !/model/i.test(u.label));
  if (data.length)
    out.push(
      `Recordings and memories can be trimmed too: ${data
        .sort((a, b) => b.bytes - a.bytes)
        .map((u) => `${u.label} ${bytesText(u.bytes)}`)
        .join(', ')}; Settings › Storage sets how long each is kept`,
    );
  return out;
}

/** Free space on the phone, and what Sidekick holds back. */
export function spaceLines(inv: Inventory): string[] {
  const used = inv.usage.reduce((n, u) => n + u.bytes, 0);
  const out = [
    `Storage used by Sidekick: ${bytesText(used)}${
      inv.usage.some((u) => u.bytes > 0)
        ? `: ${[...inv.usage]
            .filter((u) => u.bytes > 0)
            .sort((a, b) => b.bytes - a.bytes)
            .map((u) => `${u.label} ${bytesText(u.bytes)}`)
            .join(', ')}`
        : ''
    }`,
  ];
  if (inv.total > 0)
    out.push(
      `Phone storage: ${bytesText(inv.free)} free of ${bytesText(inv.total)}; Sidekick leaves ${bytesText(inv.reserve)} free for the phone${inv.free < inv.reserve ? ' and is short of that now' : ''}`,
    );
  return out;
}

/** Everything the help tool says about downloads and space, one line each. */
export function inventoryLines(inv: Inventory): string[] {
  return [...downloadedLines(inv), ...availableLines(inv), ...spaceLines(inv), ...freeLines(inv)];
}

/**
 * The phone_info tool's downloads part: what Sidekick has downloaded with the room it takes, and
 * the phone's free space, from the same inventory as Settings › Storage. A question about both
 * went to the storage part, which knows only the free space, and got half an answer. The space
 * asked alone keeps that part: given these rows, its answer listed the downloads too.
 */
export function downloadsRows(inv: Inventory): string {
  const have = inv.items
    .filter((i) => i.installed)
    .sort((a, b) => (b.diskBytes ?? 0) - (a.diskBytes ?? 0));
  const all = bytesText(have.reduce((n, i) => n + (i.diskBytes ?? 0), 0));
  const lines = [
    have.length
      ? `Downloaded by Sidekick: ${have.map((i) => `${i.label} ${sizeOf(i)}`).join(', ')}`
      : 'Downloaded by Sidekick: nothing yet',
    ...(have.length ? [`Room the downloads take together: ${all}`] : []),
    inv.total > 0
      ? `Free on the phone: ${bytesText(inv.free)} of ${bytesText(inv.total)}`
      : 'Free on the phone: could not be read',
  ];
  return `Sidekick’s downloads and the phone’s space, read just now:\n${lines.map((l) => `- ${l}`).join('\n')}\nAnswer from these lines only: name what Sidekick has downloaded with the sizes, say how much room it takes together, and how much is free on the phone.\n`;
}

/**
 * A short summary alongside any help answer that is not the resources part, so a question about
 * downloads or space is answered from facts whichever part the model chose.
 */
export function inventorySummary(inv: Inventory): string {
  const space = spaceLines(inv);
  return [
    'Downloads and space (use only if the question is about them):',
    ...downloadedLines(inv),
    ...availableLines(inv).slice(0, 1),
    space[space.length - 1],
  ].join('\n');
}
