// The built APK takes the same shares in every variant: the main activity has an ACTION_SEND and an
// ACTION_SEND_MULTIPLE filter for text, pictures, documents, audio, video and files, and the
// android.app.shortcuts meta-data that names the sharing shortcut's target. Reads the
// output of `aapt2 dump xmltree --file AndroidManifest.xml <apk>` (stdin or the file named), prints
// what is missing and exits 1. Used by ci.yml (release) and replay-apk.yml (debug / replay).
import { readFileSync } from 'node:fs';

export const ACTIONS = ['android.intent.action.SEND', 'android.intent.action.SEND_MULTIPLE'];
export const TYPES = ['text/*', 'image/*', 'application/*', 'audio/*', 'video/*', '*/*'];

/** The (action, mimeType) pairs the manifest's intent filters accept, from an xmltree dump. */
export function shareFilters(tree) {
  const pairs = new Set();
  let filter = null;
  let depth = -1;
  for (const line of tree.split('\n')) {
    const indent = line.length - line.trimStart().length;
    const t = line.trim();
    // A new filter, or any element at the filter's own level or above it, ends the one before.
    if (filter && t.startsWith('E: ') && indent <= depth) {
      flush(filter, pairs);
      filter = null;
    }
    if (t.startsWith('E: intent-filter')) {
      filter = { actions: [], types: [] };
      depth = indent;
      continue;
    }
    if (!filter) continue;
    const name = /android:name\([^)]*\)="([^"]+)"/.exec(t);
    if (name && ACTIONS.includes(name[1])) filter.actions.push(name[1]);
    const mime = /android:mimeType\([^)]*\)="([^"]+)"/.exec(t);
    if (mime) filter.types.push(mime[1]);
  }
  if (filter) flush(filter, pairs);
  return pairs;
}

function flush(filter, pairs) {
  for (const a of filter.actions) for (const t of filter.types) pairs.add(`${a} ${t}`);
}

/** The meta-data that names the share target of the "Ask Sidekick" sharing shortcut. */
export const SHORTCUTS_META = 'android.app.shortcuts';

/** What the manifest lacks of the shares every variant must take (empty: nothing). */
export function missingShares(tree) {
  const have = shareFilters(tree);
  const missing = [];
  for (const a of ACTIONS)
    for (const t of TYPES) if (!have.has(`${a} ${t}`)) missing.push(`${a} ${t}`);
  if (!tree.includes(`"${SHORTCUTS_META}"`)) missing.push(`meta-data ${SHORTCUTS_META}`);
  return missing;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tree = readFileSync(process.argv[2] ?? 0, 'utf8');
  const missing = missingShares(tree);
  if (missing.length) {
    console.error(`::error::the manifest does not take these shares: ${missing.join(', ')}`);
    process.exit(1);
  }
  console.log('every share filter is in the manifest');
}
