/**
 * The phone side of the file readers: a file (path, file:// or content:// address) as a
 * ByteSource read in pieces through expo-file-system, so a big zip or spreadsheet is never loaded
 * whole. Everything else is in the pure readers (read.ts).
 */
import { File, FileMode } from 'expo-file-system';

import { currentRegion } from '@/engine/region';
import { MONTH_FIRST_COUNTRIES } from '@/integrations/date-words';
import { errorLabel, logLabel } from '@/engine/log';
import { type ByteSource, memorySource } from './bytes';
import { readFile, type FileRead, type ReadOptions } from './read';

const asUri = (path: string) => (/^[a-z]+:\/\//i.test(path) ? path : `file://${path}`);

/** Runs [read] with the file open as a ByteSource; the file is closed afterwards. */
export async function withFileSource<T>(
  path: string,
  read: (src: ByteSource, file: File) => Promise<T>,
): Promise<T> {
  const file = new File(asUri(path));
  const handle = file.open(FileMode.ReadOnly);
  try {
    const size = handle.size ?? file.size ?? 0;
    // One read at a time: the handle has one position.
    let queue: Promise<unknown> = Promise.resolve();
    const src: ByteSource = {
      size,
      read: (offset, length) => {
        const next = queue.then(async () => {
          const n = Math.max(0, Math.min(length, size - offset));
          if (!n) return new Uint8Array(0);
          handle.offset = offset;
          return handle.readBytes(n);
        });
        queue = next.catch(() => {});
        return next;
      },
    };
    return await read(src, file);
  } finally {
    try {
      handle.close();
    } catch {}
  }
}

/** Countries that write dates month first (3/4 is 4 March elsewhere). */
const MONTH_FIRST = MONTH_FIRST_COUNTRIES;

/** Up to this size a file that failed to read in pieces is read again whole. */
const WHOLE_READ_BYTES = 60_000_000;

/**
 * Reads the file at [path] with the right reader for its kind (see read.ts). Read in pieces
 * first; when that throws, or a workbook or zip comes back unreadable, it is read again whole
 * from memory (a phone attached a 20,000-row workbook that failed with no reason in the log).
 */
export async function readDeviceFile(path: string, name: string, mime?: string): Promise<FileRead> {
  let country: string | null = null;
  try {
    country = currentRegion().country;
  } catch {}
  const opts: ReadOptions = { monthFirst: !!country && MONTH_FIRST.has(country.toUpperCase()) };
  let first: FileRead | null = null;
  let failure: unknown = null;
  try {
    first = await withFileSource(path, (src) => readFile(src, name, mime, opts));
    if (
      first.kind !== 'none' ||
      !WHOLE_AGAIN.has(first.type) ||
      /too big|password/i.test(first.text)
    )
      return first;
  } catch (e) {
    failure = e;
    console.log(`[files] read in pieces failed: ${errorLabel(e)}`);
  }
  try {
    const file = new File(asUri(path));
    if ((file.size ?? 0) > WHOLE_READ_BYTES) {
      if (first) return first;
      throw failure;
    }
    const again = await readFile(memorySource(await file.bytes()), name, mime, opts);
    console.log(`[files] read whole: ${logLabel(again.kind)}`);
    return again.kind === 'none' && first ? first : again;
  } catch (e) {
    if (first) return first;
    console.log(`[files] whole read failed: ${errorLabel(e)}`);
    throw failure ?? e;
  }
}

/** Kinds read again whole when reading in pieces found them unreadable. */
const WHOLE_AGAIN = new Set<FileRead['type']>([
  'xlsx',
  'xls',
  'ods',
  'docx',
  'pptx',
  'odt',
  'odp',
  'epub',
  'zip',
]);
