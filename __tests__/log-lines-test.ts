/**
 * The app's log lines (`[ask] …`, `[decide] …`) print in release builds, to the phone's own log
 * only, so real use leaves timings to look at. They must hold timings, labels and counts: never
 * the question, the answer, a name, a file name or anything from memory (src/engine/log.ts).
 * This checks the helpers, every call site, and that nothing strips the lines from a release.
 */
import * as fs from 'fs';
import * as path from 'path';

import { argsLabel, errorLabel, fileKind, logLabel, logWord } from '@/engine/log';
import { toolByName } from '@/engine/tools-logic';

const ROOT = path.join(__dirname, '..');

describe('what a log line may carry', () => {
  test('an error keeps its kind and plain words; quoted text, paths and links go', () => {
    expect(errorLabel(new Error('Model not loaded'))).toBe('Error: Model not loaded');
    expect(errorLabel(new TypeError('Cannot read "dinner with Anna" of undefined'))).toBe(
      'TypeError: Cannot read "…" of undefined',
    );
    expect(
      errorLabel(new Error("no file '/storage/emulated/0/Documents/Letter to Anna.pdf'")),
    ).toBe('Error: no file "…"');
    const open = errorLabel(
      new Error('open failed: /storage/emulated/0/Documents/Anna.pdf (ENOENT)'),
    );
    expect(open).toBe('Error: open failed: <path> (ENOENT)');
    expect(errorLabel('fetch https://example.com/search?q=annas+birthday failed')).toBe(
      'fetch <path> failed',
    );
    expect(errorLabel(new Error("couldn't start"))).toBe("Error: couldn't start");
    expect(errorLabel(Object.assign(new Error('Generation failed'), { code: 'ERR_LLM' }))).toBe(
      'Error ERR_LLM: Generation failed',
    );
    expect(errorLabel(null)).toBe('null');
  });

  test('an error is one line and never long', () => {
    const long = errorLabel(new Error(`first line\nsecond line ${'word '.repeat(200)}`));
    expect(long).not.toContain('\n');
    expect(long.length).toBeLessThanOrEqual(161);
  });

  test("a model's reply prints as its first word only", () => {
    expect(logWord('ANSWER')).toBe('ANSWER');
    expect(logWord('  do \n')).toBe('do');
    expect(logWord('LOOKUP when is Annas birthday')).toBe('LOOKUP');
    expect(logWord('"Anna\'s birthday is in May"')).toBe('Annas');
    expect(logWord('x'.repeat(100))).toHaveLength(24);
    expect(logWord('')).toBe('-');
    expect(logWord(null)).toBe('-');
    expect(logWord('…')).toBe('-');
  });

  test('a label is short and loses quoted text', () => {
    expect(logLabel('Looking at the picture…')).toBe('Looking at the picture…');
    expect(logLabel('Listening for "hey Anna"')).toBe('Listening for "…"');
    expect(logLabel('a'.repeat(100)).length).toBeLessThanOrEqual(41);
    expect(logLabel('')).toBe('-');
  });

  test("a tool's arguments print as choices, flags and lengths, never their words", () => {
    const remember = toolByName('remember');
    expect(argsLabel({ do: 'forget', fact: 'my test locker code' }, remember)).toBe(
      'do=forget fact=19ch',
    );
    expect(argsLabel({ do: 'Remember', fact: 'code is 2468' }, remember)).toBe(
      'do=remember fact=12ch',
    );
    // A key the tool doesn't have may be content: counted only.
    expect(argsLabel({ 'anna lives at 14 elm road': true, fact: 'x' }, remember)).toBe(
      'fact=1ch +1 other',
    );
    expect(argsLabel({ on: false, minutes: 30 }, { args: { on: {}, minutes: {} } })).toBe(
      'on=false minutes=#',
    );
    expect(argsLabel(undefined, remember)).toBe('');
    expect(argsLabel({ fact: 'x' }, undefined)).toBe('');
  });

  test('a file prints as its kind, never its name', () => {
    expect(fileKind('/storage/Documents/Letter to Anna.PDF')).toBe('.pdf');
    expect(fileKind('content://docs/document/primary%3ANotes%2Fanna.txt')).toBe('.txt');
    expect(fileKind('Letter to Anna')).toBe('file');
    expect(fileKind(null)).toBe('file');
  });
});

// ---- Every call site ----

type Call = { file: string; line: number; text: string };

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx|js)$/.test(f.name) && !/\.test\./.test(f.name)) out.push(p);
  }
  return out;
}

/** The arguments of each console.log / info / warn / error / debug call in [src]. */
function consoleCalls(file: string, src: string): Call[] {
  const out: Call[] = [];
  const re = /console\.(log|info|warn|error|debug)\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let i = re.lastIndex;
    let depth = 1;
    let quote: string | null = null;
    // Depths at which a `${` opened inside a template, to return to the template at its `}`.
    const templates: number[] = [];
    for (; i < src.length && depth > 0; i++) {
      const c = src[i];
      if (quote) {
        if (c === '\\') i++;
        else if (quote === '`' && c === '$' && src[i + 1] === '{') {
          templates.push(depth);
          quote = null;
          depth++;
          i++;
        } else if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '(' || c === '{') depth++;
      else if (c === ')' || c === '}') {
        depth--;
        if (templates.at(-1) === depth) {
          templates.pop();
          quote = '`';
        }
      }
    }
    out.push({
      file,
      line: src.slice(0, m.index).split('\n').length,
      text: src.slice(re.lastIndex, i - 1),
    });
  }
  return out;
}

/** The `${…}` parts of the outermost template(s) in [text], whitespace folded. */
function interpolations(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '$' || text[i + 1] !== '{') continue;
    let depth = 1;
    let j = i + 2;
    for (; j < text.length && depth > 0; j++) {
      if (text[j] === '{') depth++;
      else if (text[j] === '}') depth--;
    }
    out.push(
      text
        .slice(i + 2, j - 1)
        .replace(/\s+/g, ' ')
        .trim(),
    );
    i = j - 1;
  }
  return out;
}

/** Safe whatever the values: a helper's output, a count, a number, or one of two fixed words. */
const SAFE: RegExp[] = [
  /^(errorLabel|logWord|logLabel|fileKind|argsLabel|calendarLine)\([^()]*(\([^()]*\)[^()]*)*\)$/,
  /^[\w.?!()[\]]+\.length$/,
  /^.+ \? '[^'$]*' : '[^'$]*'$/,
  /^Date\.now\(\) - [\w. -]+$/,
  /^[\w.?]+\.toFixed\(\d\)$/,
  /^Math\.round\([\w.?() /*-]+\)$/,
  /^[A-Z][A-Z_]+ \/ 1000$/,
];

/**
 * Looked at one by one: each is a label, an id, a count or a time the app made itself. A new or
 * changed `${…}` in a log line fails the test below until it goes through a helper in
 * src/engine/log.ts, or is added here after the same look.
 */
const REVIEWED: Record<string, string[]> = {
  // The camera scan: its measure (duration | times | when | state | changes), frames kept and looked at.
  'src/engine/ambient.ts': ['req.measure', 'r.kept', 'r.looked'],
  'src/engine/store-update.ts': ['state.state'], // newer | current | unknown
  'src/integrations/calendar.ts': ['via', 'loaded.via'], // next | legacy: the API that answered
  'src/engine/long-read.ts': ['read'], // parts read: a count
  // What a search is after (file | photo | other) and what was done (pick | photos off | off): fixed words.
  'src/engine/phone-search.ts': ['wanted', 'gate'],
  // A speech model's id (canary | parakeet-v3 | …, not which language) and why it was fetched (travel | user | chat).
  'src/engine/language-packs.ts': ['p.bundle', 'q.by'],
  // The picture search's numbers: best score, bar, moments found.
  'src/engine/shared-doc.ts': [
    "total ?? 'no number'", // the count over a video's moments
    "m?.best.toFixed(3) ?? '-'",
    "m?.bar.toFixed(3) ?? '-'",
    'm?.moments.length ?? 0',
  ],
  'src/engine/location.ts': ['posMs'], // ms the position took
  'src/engine/save-as.ts': ['spec.kind'], // bar | line | pie | scatter
  // Counts: pages in the PDF, pages straightened, lines of words read.
  'src/engine/scan.ts': ['pdf.pages', 'photos.length - asTaken', 'words'],
  'src/engine/approvals.ts': ['req.tool'], // a tool name, from the catalog
  // How whose notifications were settled: a fixed label (notification-scope-logic.ts ScopeNote).
  'src/engine/tools.ts': ['how'],
  'src/engine/assistant.ts': [
    // Fixed labels of the app's state (camera open, picture kept…), never words of the request.
    "told.join(', ') || 'none'",
    'waited', // a time
    'task.estimateMs', // a time, from the phone's own measured step times
    'n', // a width: 1 or 2
    'why', // a fixed reason for it (agent-concurrency.ts)
    'input.n', // a plan step's number
    'input.at', // an item's number within it
    'step.tool', // a tool name from the plan, checked against the catalog
    'planned.plan.length', // steps in the plan
    'planned.ms', // the plan pass's time
    'r.ms', // the next step pass's time
    'i + 1', // a part's place in a several-part request
    'reason', // why the chat is being shortened: 'idle' | 'full' | …
    'c.usedTokens()',
    'decisionLabel(decision)', // answer | lookup | do:<tool> …
    'decisionLabel(final.decision)', // the same, after the check left to the card's wait
    'where', // 'beside the card' | 'before the tool'
    'mem', // '' or ' memory'
    'ms',
    'decision.tool',
    'spec.name', // the drafted tool's name, from the catalog
    'pending.tool', // a tool name (pending-question.ts)
    "fill?.error ?? fill?.tool ?? 'none'", // "<argument name> missing", a tool name
    'fill?.ms ?? 0', // the argument step's time
    'again', // '' or why the arguments were asked twice: a fixed label (fill-call.ts retryLabel)
    "other ? (recall.mode === 'recall' ? 'now' : 'earlier') : 'none'", // which other view went with a look
    'stages.text(stats.ttftMs)', // fixed stage names and times (answer-stages.ts)
    // A long message's reply: lengths and times, no text (long-input.ts).
    'question.length',
    'questionLine.length',
    'stats.ttftMs',
    'stats.totalMs',
    'recall.mode', // live | recall
    'recall.verified ?? 0', // how many matches Gemma looked at
    "recall.count != null ? ` sightings=${recall.count}` : ''", // the number of separate sightings
    "recall.none ? ` none=${recall.none}` : ''", // matched | kept
    'split.ms',
    "outcomes.map((o) => o.state).join(', ')", // done | waiting | failed | stopped, per part
    "recall.media?.kind ?? 'none'",
    'sorterLabel(sorter)', // the kept sorter prompt: hit | waited for its prefill | miss (fixed words)
  ],
  // A pass kind (facts | names | …), why it waits (phone hot | budget used (N of N s …)), token
  // counts, seconds and the thermal level (cool | warm | hot).
  // what: which step (save, pick, restore); counts of rows and files; the backup layout's number.
  'src/backup/backup-ui.ts': ['what'],
  'src/backup/backup.ts': [
    'total',
    'opened.files',
    'manifest.dataVersion',
    'rows',
    'files',
    'lost',
  ],
  // How many files, how many of them unread, and a code of ours (stopped, no-space, io).
  'src/engine/data-export.ts': ['r.files', 'r.missing', 'why'],
  'src/engine/background-budget.ts': [
    'kind',
    'why',
    'secs',
    'size',
    'used',
    'limit',
    'windowMin',
    'level',
  ],
  // How many closer looks, their time, and each part's size and place in percent of the photo.
  'src/engine/closer-look.ts': ['looks', 'ms', 'sizes'],
  'src/engine/describe-photos.ts': ['next.id', 'plan'], // plan: load | run (a label)
  'src/engine/downloads.ts': ['f.name', 'st.reason', 'attempt + 1'], // a model file of the catalog
  'src/engine/interpreter.ts': [
    'c.kind',
    'theirs.code', // a language code
    'l.code', // a language code
    'JSON.stringify({ side: turn.side, lang: theirs.code, ...timing })', // side, language code, ms
  ],
  // A backend name, a load time, a kept prompt's place in the list and its state (kept | reading |
  // none | ?).
  'src/engine/llm.ts': [
    'c.backend',
    'r.backend',
    'r.initMs',
    'i + 1',
    'before',
    'saved.backend', // cpu | gpu | npu | tensor
    'speeds', // those, with their measured speeds
    'best.candidate.backend',
    'tried',
    // The pass's own name (a fixed label: sorter | fill | answer | side ...) and the ms it waited.
    "opts?.pass ?? (opts?.scratch ? 'side' : 'answer')",
    'loadMs',
    'queuedMs',
  ],
  'src/engine/memory-pressure.ts': ['why', 'e.level', "e.freed.join(', ') || 'caches'"],
  'src/engine/model-updates.ts': ['name'], // a model file of the catalog
  'src/engine/photo-edit.ts': ['r.ms', 'r.segMs', 'r.width', 'r.height'],
  'src/engine/picture.ts': ['r.width', 'r.height', 'r.ms'],
  // result: started | denied | unsupported | no_mic_permission | failed; language codes; why it
  // stopped (fixed words, or Android's); counts of lines.
  'src/engine/subtitles.ts': [
    'result',
    'language.code',
    "translate ? ` to ${mine.code}` : ''",
    'reason',
    'shownLines',
    'queue.dropped',
  ],
  // Counts, the plan's tool names (a fixed catalog), step states and times; nothing the person said.
  'src/engine/tasks.ts': [
    'input.n',
    'input.at',
    'step.tool',
    'clock() - s0',
    "outcomes.map((o) => o.state).join(', ')",
    'end - t0',
    "stop.map((r) => r.tool).join(', ')",
    'active.size',
    "[...active].map((r) => r.tool).join(', ') || 'none'",
  ],
  'src/engine/routines.ts': ['r.id'], // "r" + time + random, not what was said
  // src: " · N memories"; voiceMs, heardToWordMs: a time; why: a fixed reason (notSpokenWhy).
  'src/features/ask/AskScreen.tsx': [
    'r.ms',
    'r.ttftMs',
    'src',
    'voiceMs',
    'heardToWordMs',
    'why',
    'replyWindowLabel(windowState)', // one of four fixed labels (reply-window.ts)
    'step', // entryListenStep: one of fixed labels (entry-listen-logic.ts)
  ],
  'src/files/read.ts': ['type', 'extOf(e.name)'], // file kind, file ending
  'src/memory/db.ts': ['tKey - t0', "suffix || 'the file'", "moved.join(', ') || 'nothing'"], // -wal, -shm, db
  // Whether each fast-model file is there (true or false).
  'src/engine/fast-embed.ts': [
    'isDownloaded(FAST_EMBED_FILES.vision)',
    'isDownloaded(FAST_EMBED_FILES.text)',
    'isDownloaded(FAST_EMBED_FILES.merges)',
  ],
  // Counts of frames and vectors, and the vector table's shape (int8:512).
  'src/memory/frames.ts': [
    // The iPhone watch feed: frames handed over and left out as unchanged (counts).
    'feedCount.fed',
    'feedCount.same',
    'frames.filter((f) => f.vec2).length',
    'frames.filter((f) => f.vector).length',
    'shape',
    'stored.rows[0]?.n',
    'dist.size',
  ],
  // Counts of matches in each search space, and the best similarity (a number).
  'src/memory/recall.ts': [
    'ingested',
    'matches.length', // how many of the nearest frames Gemma checks
    'fused.confident[0]?.votes ?? 0', // how many spaces agree on the best frame
    "n ?? 'no number'", // how many Gemma counted in it
    'i + 1', // which glance a count looked at
    "total ?? 'none'", // the count over the glances
  ],
  'src/memory/photo-ocr.ts': ['momentId'],
  // The camera frame's verdict (a fixed reason word), its size and the count of characters read.
  'src/engine/photo-ocr.ts': [
    'verdict.why',
    "verdict ? `${verdict.width}x${verdict.height}` : 'size unknown'",
    'text?.length ?? 0',
  ],
  'src/memory/retention.ts': ['deleted'], // a count of small pictures
  'src/memory/scenes.ts': ['made'], // a count of scenes
  'src/memory/reclaim.ts': ["rebuilt.join(', ') || 'none'"], // index names
  'src/memory/sources.ts': ['kind', 'r.ocrPages', 'r.pages', 'r.pagesRead', 'source'], // file | event | contact …
  'src/memory/store.ts': [
    // Voice ids and how alike they sound.
    "all .map((x) => ({ x, sim: cosine(voice, x.centroid) })) .sort((p, q) => q.sim - p.sim) .slice(0, 5) .map(({ x, sim }) => `${x.id}${x.isOwner ? '*' : ''}=${sim.toFixed(2)}`) .join(' ')",
    'count',
    's.id',
    'joined.id',
    'n',
    'id',
    'lists.map((l) => l.length)',
  ],
  'src/video/player.ts': ['d.now() - t0', 'd.now() - f0', 'd.now() - a0'], // times, from an injected clock
  'src/engine/knowledge-packs.ts': ['p.id'], // wikipedia | dictionary: the pack's fixed name
  'src/web/product.ts': [
    'kind', // medicine | food | recall
    'why', // none | unsaid | off | offline: the reason nothing was stated
    'namedIn', // time the name pass took
    "[...new Set(sources.map((s) => s.name))].join(', ')", // Wikipedia, openFDA …: the app's sources
  ],
  'src/web/lookup.ts': [
    'tWords',
    'searchMs', // time the search took
    "[...new Set(found.map((w) => w.name))].join(', ')", // Wikipedia, DuckDuckGo …: the app's sources
    'premiseFound', // the premise check: none, no sources, right, wrong, unsaid (premise-logic.ts)
  ],
  // Deep research: counts, times and the reason it stopped (a fixed word), never the topic.
  'src/web/deep-research.ts': [
    'round',
    'noted',
    'dropped',
    'timings.planMs',
    'timings.searchMs',
    'timings.readMs',
    'timings.noteMs',
    'timings.writeMs',
    'elapsed()',
    'used()',
    'stopped',
  ],
  'src/web/research.ts': [
    'pagesRead',
    'timings.planMs',
    'timings.searchMs',
    'timings.readMs',
    'timings.writeMs',
  ],
};

/** Benches print their own test questions and the answers to them; they run only when started. */
const isBench = (file: string) => /bench/.test(file);

const calls = sourceFiles(path.join(ROOT, 'src'))
  .concat(path.join(ROOT, 'index.js'))
  .map((f) => ({ rel: path.relative(ROOT, f).split(path.sep).join('/'), abs: f }))
  .filter((f) => !isBench(f.rel))
  .flatMap((f) => consoleCalls(f.rel, fs.readFileSync(f.abs, 'utf8')));

describe('every log line in the app', () => {
  test('there are log lines to check', () => {
    expect(calls.length).toBeGreaterThan(100);
    expect(calls.some((c) => c.text.includes('[decide] '))).toBe(true);
    expect(calls.some((c) => c.text.includes('[ask] '))).toBe(true);
  });

  test('is written out in place, so it can be read here', () => {
    const notLiteral = calls
      // A comment may sit before the text.
      .filter((c) => !/^\s*(\/\/[^\n]*\n\s*)*[`'"]/.test(c.text))
      .map((c) => `${c.file}:${c.line}`);
    expect(notLiteral).toEqual([]);
  });

  test('is one piece of text (a second argument would print as it is)', () => {
    const more = calls
      .filter((c) => /[`'"]\s*,\s*[^\s)]/.test(c.text.replace(/\$\{[^`]*\}/g, '')))
      .map((c) => `${c.file}:${c.line}`);
    expect(more).toEqual([]);
  });

  test('prints only helpers, counts, times and reviewed labels', () => {
    const unsafe: string[] = [];
    for (const c of calls) {
      for (const part of interpolations(c.text)) {
        if (SAFE.some((re) => re.test(part))) continue;
        if (REVIEWED[c.file]?.includes(part)) continue;
        unsafe.push(`${c.file}:${c.line}  \${${part}}`);
      }
    }
    expect(unsafe).toEqual([]);
  });

  test('the reviewed list has nothing left over', () => {
    const seen = new Set(calls.flatMap((c) => interpolations(c.text).map((p) => `${c.file}|${p}`)));
    const stale = Object.entries(REVIEWED).flatMap(([file, parts]) =>
      parts.filter((p) => !seen.has(`${file}|${p}`)).map((p) => `${file}  \${${p}}`),
    );
    expect(stale).toEqual([]);
  });

  test('none prints a raw error', () => {
    const raw = calls
      .filter((c) => /String\(\s*(e|err|error)\s*\)|\.message\b|\.stack\b/.test(c.text))
      .map((c) => `${c.file}:${c.line}`);
    expect(raw).toEqual([]);
  });
});

describe('release builds keep the log lines', () => {
  test('no build setting strips console.log', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => /remove-console/.test(d))).toEqual([]);
    for (const name of ['babel.config.js', 'metro.config.js', '.babelrc', 'app.json']) {
      const file = path.join(ROOT, name);
      if (!fs.existsSync(file)) continue;
      expect(fs.readFileSync(file, 'utf8')).not.toMatch(
        /remove-console|drop_console|pure_funcs|console\.log\s*=/,
      );
    }
  });

  test('no log line waits for a development build, and nothing replaces console.log', () => {
    const files = sourceFiles(path.join(ROOT, 'src')).concat(path.join(ROOT, 'index.js'));
    const gated: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      if (
        /__DEV__\s*(&&|\?)\s*console\.|if\s*\(__DEV__\)\s*\{?\s*console\./.test(src) ||
        /console\.(log|info)\s*=[^=]/.test(src)
      )
        gated.push(path.relative(ROOT, f));
    }
    expect(gated).toEqual([]);
  });
});
