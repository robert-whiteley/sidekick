/**
 * What each deletion removes, in counts and sizes, for the delete confirmation
 * (delete-confirm.ts). The same lines whether the delete was started from Settings or by
 * voice or chat (app-settings.ts), so the app behaves the same everywhere.
 */
import { requestDelete } from './delete-confirm';
import { platformText } from './platform-text';
import { PICTURE_FILES } from './models';
import { formatBytes, type StorageKind } from './storage';
import { measureUsageNow } from './storage-monitor';
import { galleryStats } from '@/memory/gallery';
import { BYTES_PER_PHOTO } from '@/memory/gallery-logic';
import { countMoments } from '@/memory/store';
import { countVideo } from '@/memory/timeline';
import { trackSize } from '@/memory/places-store';
import { countKind } from '@/memory/sources';

export type DeleteWhat =
  | { kind: 'range'; from: number; to: number; label: string }
  | {
      kind: 'source';
      source: 'notes' | 'folders' | 'calendar' | 'contacts' | 'notifications';
    }
  | { kind: 'everything' }
  | { kind: 'pictureModel' }
  | { kind: 'folder'; label: string }
  | { kind: 'keep'; media: StorageKind | 'memories'; line: string; before?: number }
  | { kind: 'routine'; label: string }
  /** One video read from a link or file: its text and frames (memory/timeline.ts). */
  | { kind: 'video'; sourceId: number; title: string }
  | { kind: 'locationHistory' }
  /** The owner's learned voice (Forget my voice). */
  | { kind: 'ownerVoice' }
  /** The photo index: all of it (photo search off), or to be read again ([again]). */
  | { kind: 'photos'; again: boolean }
  | { kind: 'photoFolder'; label: string }
  | { kind: 'pickedFile'; label: string }
  /** Folders and files off: everything read from them, and the picks. */
  | { kind: 'folderSource' };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const memories = (n: number) => plural(n, 'memory', 'memories');
const safe = async <T>(f: () => Promise<T>, fallback: T): Promise<T> => {
  try {
    return await f();
  } catch {
    return fallback;
  }
};

/** Rows of the record of what Sidekick did in [from, to) (memory/activity.ts); -1 unknown. */
async function recordRows(from: number, to: number): Promise<number> {
  try {
    // Loaded on use: the memory database opens with it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { countActivity } = require('@/memory/activity') as typeof import('@/memory/activity');
    return await countActivity(from, to);
  } catch {
    return -1;
  }
}
const recordLine = (n: number) =>
  n > 0 ? [`${plural(n, 'row')} of the record of what Sidekick did.`] : [];

const SOURCE_KIND = {
  notes: { kind: 'note', one: 'note', many: 'notes', title: 'notes' },
  folders: {
    kind: 'file',
    one: 'passage read from folders',
    many: 'passages read from folders',
    title: 'files read from folders',
  },
  calendar: {
    kind: 'event',
    one: 'calendar event',
    many: 'calendar events',
    title: 'calendar events',
  },
  contacts: { kind: null, one: '', many: '', title: 'the contacts copy' },
  notifications: {
    kind: 'notification',
    one: 'kept notification',
    many: 'kept notifications',
    title: 'notifications',
  },
} as const;

/** The sheet's title and lines for [w]. */
export async function deleteLines(
  w: DeleteWhat,
): Promise<{ title: string; lines: string[]; exportFirst: boolean }> {
  switch (w.kind) {
    case 'range': {
      const n = await safe(() => countMoments(w.from, w.to), -1);
      const did = await recordRows(w.from, w.to);
      return {
        title: `Delete ${w.label}?`,
        lines: [
          n >= 0
            ? `${memories(n)} from ${w.label} are deleted: what was heard, said, seen and asked.`
            : `Everything from ${w.label} is deleted.`,
          ...recordLine(did),
        ],
        exportFirst: n !== 0 || did > 0,
      };
    }
    case 'source': {
      const k = SOURCE_KIND[w.source];
      const kind = k.kind;
      const n = kind ? await safe(() => countKind(kind), -1) : -1;
      return {
        title: `Delete ${k.title}?`,
        lines: [
          n >= 0
            ? `${plural(n, k.one, k.many)} deleted.`
            : `Everything kept from ${k.title} is deleted.`,
          'The source is turned off. The originals on your phone are not touched.',
        ],
        exportFirst: n !== 0,
      };
    }
    case 'everything': {
      const u = await safe(measureUsageNow, null);
      const n = await safe(() => countMoments(0, Date.now() + 60_000), -1);
      const total = u ? Object.values(u).reduce((a, b) => a + b, 0) : 0;
      const did = await recordRows(0, Date.now() + 60_000);
      return {
        title: 'Delete everything?',
        lines: [
          ...(n >= 0 ? [`${memories(n)}.`] : []),
          ...recordLine(did),
          ...(u ? [`${formatBytes(total)} of photos, video, audio, text and models.`] : []),
          platformText('deleteAllBody'),
        ],
        exportFirst: true,
      };
    }
    case 'pictureModel': {
      const bytes = PICTURE_FILES.model.bytes + PICTURE_FILES.decoder.bytes;
      return {
        title: 'Delete the picture model?',
        lines: [
          `The picture model (${formatBytes(bytes)}) is deleted. Pictures already made stay.`,
        ],
        exportFirst: false,
      };
    }
    case 'folder':
      return {
        title: 'Remove this folder?',
        lines: [
          `What Sidekick read from “${w.label}” is deleted from its index.`,
          'Your files are not touched.',
        ],
        exportFirst: false,
      };
    case 'keep': {
      const u = w.media === 'memories' ? null : await safe(measureUsageNow, null);
      const n =
        w.media === 'memories' && w.before ? await safe(() => countMoments(0, w.before!), -1) : -1;
      const size = u && w.media !== 'memories' ? u[w.media] : 0;
      return {
        title: 'Keep less?',
        lines: [
          w.line,
          ...(n >= 0 ? [`${memories(n)} are that old now.`] : []),
          ...(size ? [`All of it takes ${formatBytes(size)} now; the older part is deleted.`] : []),
        ],
        exportFirst: true,
      };
    }
    case 'locationHistory': {
      const n = await safe(trackSize, -1);
      return {
        title: 'Delete location history?',
        lines: [
          n >= 0
            ? `${plural(n, 'remembered position')} and the town names on your memories are deleted.`
            : 'Every remembered position and the town names on your memories are deleted.',
          'Your named places stay.',
        ],
        exportFirst: false,
      };
    }
    case 'ownerVoice':
      return {
        title: 'Forget your voice?',
        lines: [
          'What Sidekick learned of how you sound is deleted.',
          'Your questions and memories stay. It learns your voice again from your next spoken questions; until then any voice can interrupt an answer.',
        ],
        exportFirst: false,
      };
    case 'photos': {
      const g = await safe(galleryStats, null);
      const n = g?.photos ?? -1;
      return {
        title: w.again ? 'Remove the photo index?' : 'Stop searching photos?',
        lines: [
          n >= 0
            ? `What Sidekick read from ${plural(n, 'photo')} (${formatBytes(n * BYTES_PER_PHOTO)}) is deleted.`
            : 'What Sidekick read from your photos is deleted.',
          w.again
            ? 'They are read again, newest first. Your photos are not touched.'
            : 'Your photos are not touched.',
        ],
        exportFirst: false,
      };
    }
    case 'photoFolder':
      return {
        title: 'Remove this photo folder?',
        lines: [
          `What Sidekick read from “${w.label}” is deleted from its index.`,
          'Your photos are not touched.',
        ],
        exportFirst: false,
      };
    case 'pickedFile':
      return {
        title: 'Remove this file?',
        lines: [
          `What Sidekick read from “${w.label}” is deleted from its index.`,
          'The file is not touched.',
        ],
        exportFirst: false,
      };
    case 'folderSource': {
      const n = await safe(() => countKind('file'), -1);
      return {
        title: 'Stop searching folders and files?',
        lines: [
          n >= 0
            ? `${plural(n, 'passage')} read from your folders and files are deleted, and the picked folders and files are forgotten.`
            : 'Everything read from your folders and files is deleted, and the picks are forgotten.',
          'Your files are not touched.',
        ],
        exportFirst: false,
      };
    }
    case 'video': {
      const n = await safe(() => countVideo(w.sourceId), null);
      return {
        title: 'Forget this video?',
        lines: [
          n
            ? `What Sidekick kept of “${w.title}” is deleted: ${plural(n.text, 'passage')} of what is said and ${plural(n.frames, 'picture')}.`
            : `What Sidekick kept of “${w.title}” is deleted.`,
          'The video itself is not touched, and nothing about it stays in memory.',
        ],
        exportFirst: false,
      };
    }
    case 'routine':
      return {
        title: 'Delete this routine?',
        lines: [`The routine “${w.label}” is deleted.`],
        exportFirst: false,
      };
  }
}

/** Opens the delete confirmation for [w]; [run] deletes once DELETE is typed. */
export async function askToDelete(w: DeleteWhat, run: () => Promise<void> | void) {
  requestDelete({ ...(await deleteLines(w)), run });
}
