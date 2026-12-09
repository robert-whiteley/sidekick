// The product requirements ledger (docs/requirements.yml) is complete and honest:
//
//   node scripts/requirements-check.mjs [--root <dir>] [--list]
//
// Fails (exit 1) when an `app` or `release` requirement is `open`, a `done` one has no evidence
// (or none of its evidence is a path that exists), a `needs-device` one does not point at a [DEVICE] row
// of docs/retest, a `declined-by-owner` one has no quote, an `owner-step` one does not say what
// the owner must do (owner_action), a `needs-hardware` one does not name the hardware, or an
// entry is malformed. `owner-step` (only the owner can do it: a store form, a console click) and
// `needs-hardware` (no phone we have can test it) never fail it, so they cannot deadlock the
// release gate. --list prints every requirement that is not done or declined. Used by CI (__tests__/requirements-check-test.ts) and
// by release.yml's gate, which runs before anything is built, uploaded or updated, so it needs
// nothing installed: the file is a strict YAML subset read here.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const KINDS = ['app', 'release', 'process', 'device-test'];
export const STATUSES = [
  'done',
  'open',
  'needs-device',
  'needs-hardware',
  'owner-step',
  'declined-by-owner',
];
/** Statuses --list prints: everything still to do, by us, on a phone or by the owner. */
export const PENDING = ['open', 'needs-device', 'needs-hardware', 'owner-step'];
/** Kinds that block a release while open. */
export const BLOCKING = ['app', 'release'];
const SCALARS = [
  'id',
  'req',
  'source',
  'kind',
  'status',
  'device',
  'hardware',
  'owner_action',
  'quote',
  'note',
];
const LISTS = ['evidence'];

/** A YAML scalar: 'single' (with '' for a quote), "double" (JSON escapes) or plain. */
function scalar(raw, where) {
  const s = raw.trim();
  if (s.startsWith("'")) {
    if (!/^'(?:[^']|'')*'$/.test(s)) throw new Error(`${where}: unterminated single-quoted string`);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('"')) {
    try {
      return JSON.parse(s);
    } catch {
      throw new Error(`${where}: bad double-quoted string`);
    }
  }
  return s.replace(/\s+#.*$/, '');
}

const indentOf = (line) => line.length - line.trimStart().length;

/**
 * Parses the ledger: `version: N` and `requirements:`, a list of maps whose values are scalars
 * or (for `evidence`) lists of scalars. Anything else is an error, so the file can't drift into
 * YAML this reader would misread.
 */
export function parseLedger(text) {
  const out = { version: null, requirements: [] };
  let item = null;
  let itemIndent = -1;
  let listKey = null;
  let listIndent = -1;
  let inReqs = false;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\s+$/, '');
    const where = `line ${i + 1}`;
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const ind = indentOf(line);
    if (ind === 0) {
      item = null;
      listKey = null;
      const m = /^([a-z_]+):\s*(.*)$/.exec(t);
      if (!m) throw new Error(`${where}: expected a top-level key`);
      if (m[1] === 'version') out.version = Number(scalar(m[2], where));
      else if (m[1] === 'requirements' && m[2] === '') inReqs = true;
      else throw new Error(`${where}: unknown top-level key "${m[1]}"`);
      continue;
    }
    if (!inReqs) throw new Error(`${where}: indented line outside requirements`);
    if (
      listKey &&
      ind > itemIndent + 1 &&
      t.startsWith('- ') &&
      (listIndent < 0 || ind === listIndent)
    ) {
      listIndent = ind;
      item[listKey].push(scalar(t.slice(2), where));
      continue;
    }
    let rest = t;
    if (t.startsWith('- ') && (itemIndent < 0 || ind === itemIndent)) {
      itemIndent = ind;
      item = { line: i + 1 };
      out.requirements.push(item);
      rest = t.slice(2);
    } else if (!item || ind <= itemIndent) {
      throw new Error(`${where}: expected "- id: ..." to start a requirement`);
    }
    listKey = null;
    listIndent = -1;
    const m = /^([a-z_]+):\s*(.*)$/.exec(rest);
    if (!m) throw new Error(`${where}: expected "key: value"`);
    const [, key, value] = m;
    if (key in item) throw new Error(`${where}: "${key}" given twice`);
    if (LISTS.includes(key)) {
      if (value !== '') throw new Error(`${where}: "${key}" must be a list on the lines below`);
      item[key] = [];
      listKey = key;
    } else if (SCALARS.includes(key)) {
      item[key] = scalar(value, where);
    } else {
      throw new Error(`${where}: unknown key "${key}"`);
    }
  }
  return out;
}

/** Whether one evidence entry is well formed and, when it names a path, that the path exists. */
function evidenceError(e, root) {
  if (/^PR #\d+\b/.test(e)) return null;
  if (/^flow: \S+/.test(e)) return null;
  if (/^branch: \S+$/.test(e)) return null; // work in flight: only for items that are not done
  const m = /^(test|doc|retest|file): (\S+)$/.exec(e);
  if (!m) return `evidence "${e}" is not "PR #N", "flow: <name>" or "test|doc|retest|file: <path>"`;
  if (!existsSync(join(root, m[2]))) return `evidence names ${m[2]}, which does not exist`;
  return null;
}

/** Problems with the ledger: [{ id, problem }]. Empty means it passes. */
export function checkLedger(ledger, root) {
  const problems = [];
  const seen = new Set();
  if (ledger.version !== 1) problems.push({ id: '(file)', problem: 'version must be 1' });
  if (!ledger.requirements.length) problems.push({ id: '(file)', problem: 'no requirements' });
  for (const r of ledger.requirements) {
    const id = r.id ?? `(line ${r.line})`;
    const bad = (problem) => problems.push({ id, problem });
    if (!r.id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id))
      bad('id must be lower-case words joined by -');
    else if (seen.has(r.id)) bad('id used twice');
    seen.add(r.id);
    if (!r.req) bad('req is missing');
    if (!/^\d{4}-\d{2}-\d{2}/.test(r.source ?? ''))
      bad('source must start with the date (YYYY-MM-DD)');
    if (!KINDS.includes(r.kind)) bad(`kind must be one of ${KINDS.join(', ')}`);
    if (!STATUSES.includes(r.status)) {
      bad(`status must be one of ${STATUSES.join(', ')}`);
      continue;
    }
    for (const e of r.evidence ?? []) {
      const err = evidenceError(e, root);
      if (err) bad(err);
    }
    if (r.status === 'done') {
      const ev = r.evidence ?? [];
      if (!ev.length) bad('done without evidence');
      else if (ev.some((e) => e.startsWith('branch: ')))
        bad('done cannot rest on a branch: merge it first');
      else if (!ev.some((e) => /^(test|doc|retest|file): /.test(e)))
        bad('done needs at least one evidence path (test, file, doc or retest) that exists');
    }
    if (r.status === 'open' && BLOCKING.includes(r.kind))
      bad(`open ${r.kind} requirement: ${r.req}`);
    if (r.status === 'needs-device') {
      const m = /^(docs\/retest\/[^:]+\.md): \S/.exec(r.device ?? '');
      if (!m) bad('needs-device must name its row: device: "docs/retest/<file>.md: <row>"');
      else if (!existsSync(join(root, m[1]))) bad(`device names ${m[1]}, which does not exist`);
      else if (!readFileSync(join(root, m[1]), 'utf8').includes('**[DEVICE'))
        bad(`${m[1]} has no [DEVICE] row`);
    } else if (r.device) bad('device is only for needs-device');
    if (r.status === 'declined-by-owner' && !r.quote)
      bad("declined-by-owner needs the owner's quote");
    if (r.status === 'owner-step' && !r.owner_action)
      bad('owner-step needs owner_action: what the owner must do, and where');
    else if (r.status !== 'owner-step' && r.owner_action)
      bad('owner_action is only for owner-step');
    if (r.status === 'needs-hardware' && !r.hardware)
      bad('needs-hardware needs hardware: the device it waits for');
    else if (r.status !== 'needs-hardware' && r.hardware)
      bad('hardware is only for needs-hardware');
  }
  return problems;
}

/** Reads and checks <root>/docs/requirements.yml. */
export function run(root) {
  const text = readFileSync(join(root, 'docs', 'requirements.yml'), 'utf8');
  let ledger;
  try {
    ledger = parseLedger(text);
  } catch (e) {
    return { ledger: null, problems: [{ id: '(file)', problem: e.message }] };
  }
  return { ledger, problems: checkLedger(ledger, root) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  const root = argv.includes('--root')
    ? argv[argv.indexOf('--root') + 1]
    : join(import.meta.dirname ?? new URL('.', import.meta.url).pathname, '..');
  const { ledger, problems } = run(root);
  if (ledger) {
    const count = (s) => ledger.requirements.filter((r) => r.status === s).length;
    console.log(
      `requirements: ${ledger.requirements.length} (${STATUSES.map((s) => `${count(s)} ${s}`).join(', ')})`,
    );
    if (argv.includes('--list'))
      for (const r of ledger.requirements.filter((x) => PENDING.includes(x.status))) {
        console.log(`${r.status.padEnd(14)} ${r.kind.padEnd(11)} ${r.id}: ${r.req}`);
        if (r.owner_action) console.log(`${''.padEnd(27)}owner: ${r.owner_action}`);
        if (r.hardware) console.log(`${''.padEnd(27)}waits for: ${r.hardware}`);
      }
  }
  for (const p of problems) console.error(`${p.id}: ${p.problem}`);
  if (problems.length) {
    console.error(
      `requirements check failed: ${problems.length} problem(s) (docs/requirements.yml)`,
    );
    process.exit(1);
  }
  console.log('requirements check passed');
}
