/**
 * Dev-only interpreter bench, run by deep link (sidekick://bench?run=interpreter) on a phone set
 * up for testing. Reads what bench/interpreter put in the app's external files folder:
 * `bench-interpreter/cases.jsonl` (the app's own prompts, from prompts.ts) and
 * `bench-interpreter/audio/<lang>/<name>.wav` (made-up speech). One JSON line per case on
 * logcat: `[interp-mt] {...}` (translation / control check) and `[interp-stt] {...}`.
 * Nothing is saved; the folder is deleted by the bench script afterwards.
 */
import { Directory, File } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import { heardNotTheirs } from './interpreter-heard';
import {
  interpretText,
  interpreter,
  interpretTuning,
  lastTurnTiming,
  startInterpreter,
  stopInterpreter,
} from './interpreter';
import {
  interpretLanguage,
  interpretSystem,
  parseControlReply,
  parseTurnReply,
  partialTranslation,
  sttEngine,
  TURN_MAX_TOKENS,
  turnLine,
  turnPrompt,
  turnSystem,
} from './interpreter-logic';
import { askLlm } from './llm';

type Log = (line: string) => void;

const root = () => {
  const d = SidekickNative.getDeviceInfo();
  return `${d.externalFilesDir ?? d.filesDir}/bench-interpreter`;
};

export async function runInterpreterBench(log: Log, only?: string) {
  const dir = root();
  if (only !== 'mt') await sttCases(dir, log);
  if (only !== 'stt') await mtCases(dir, log);
}

async function mtCases(dir: string, log: Log) {
  const f = new File(`file://${dir}/cases.jsonl`);
  if (!f.exists) return log('[interp-mt] no cases.jsonl');
  const lines = (await f.text()).split('\n').filter(Boolean);
  for (const line of lines) {
    const c = JSON.parse(line) as Record<string, unknown> & {
      system: string;
      prompt: string;
      maxTokens?: number;
    };
    const t0 = Date.now();
    let first = 0;
    const r = await askLlm(
      c.prompt,
      null,
      () => {
        if (!first) first = Date.now() - t0;
      },
      {
        system: c.system,
        scratch: true,
        maxTokens: c.maxTokens ?? TURN_MAX_TOKENS,
      },
    );
    const { system: _s, prompt: _p, maxTokens: _m, ...rest } = c;
    log(
      `[interp-mt] ${JSON.stringify({ ...rest, reply: r.text, ms: Date.now() - t0, firstMs: first })}`,
    );
  }
}

async function sttCases(dir: string, log: Log) {
  const audio = new Directory(`file://${dir}/audio`);
  if (!audio.exists) return log('[interp-stt] no audio');
  for (const l of audio.list()) {
    if (!(l instanceof Directory)) continue;
    const lang = interpretLanguage(l.name);
    if (!lang) continue;
    const { kind, dir: modelDir } = sttEngine(lang);
    for (const w of l.list()) {
      if (!(w instanceof File) || !w.name.endsWith('.wav')) continue;
      const path = decodeURI(w.uri.replace(/^file:\/\//, ''));
      try {
        const r = await SidekickNative.interpretHeardWav!(path, kind, modelDir, lang.code);
        log(`[interp-stt] ${JSON.stringify({ lang: lang.code, key: w.name, ...r })}`);
      } catch (e) {
        log(`[interp-stt] ${JSON.stringify({ lang: lang.code, key: w.name, error: String(e) })}`);
      }
    }
  }
  await SidekickNative.interpretUnload?.();
}

/**
 * The translation speed bench (emulator flow `interp_turns`, docs/retest/claude-interpreter-latency.md):
 * the real session path with text in place of speech (what the owner waits for after a turn), then
 * the options for a faster turn, each timed with the runtime's own prefill and decode counts. Every
 * result is one `[interp-lat] {...}` line; `ok` is a silent check that the translation holds the
 * expected word, so no sound is needed.
 */
const LAT_LINES = [
  { en: 'Where is the train station, please?', want: /bahnhof/i },
  { en: 'How much does a ticket to Berlin cost?', want: /berlin/i },
  { en: 'I would like a table for two.', want: /tisch/i },
];

export async function runInterpreterLatencyBench(log: Log) {
  const de = interpretLanguage('de')!;
  const en = interpretLanguage('en')!;
  const out = (o: Record<string, unknown>) => log(`[interp-lat] ${JSON.stringify(o)}`);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // 1. The session as the owner meets it, with the speech model downloaded and loaded as the
  // screen opens: a turn after 5 s, one after 35 s more, one 5 s after that. Once with the turns
  // as they were ("before") and once as they are. A first session only gets the speech model
  // downloaded and the prompts read in, as an earlier visit to the screen would have.
  startInterpreter('de');
  for (let i = 0; i < 60 && interpreter.get().stt !== 'ready'; i++) await wait(10000);
  out({ path: 'setup', stt: interpreter.get().stt });
  await wait(60000);
  stopInterpreter();
  for (const legacy of [true, false]) {
    await wait(100000);
    interpretTuning.legacy = legacy;
    startInterpreter('de');
    for (const [i, gap] of [5000, 35000, 5000].entries()) {
      await wait(gap);
      const line = LAT_LINES[i % LAT_LINES.length];
      const t0 = Date.now();
      await interpretText('me', line.en);
      const said = interpreter.get().turns.at(-1)?.said ?? '';
      out({
        path: legacy ? 'session before' : 'session now',
        turn: i + 1,
        ms: Date.now() - t0,
        timing: lastTurnTiming(),
        ok: line.want.test(said),
        said,
      });
    }
    stopInterpreter();
    interpretTuning.legacy = false;
  }
  await wait(100000);

  // 2. The options, same lines, three turns each (the first of a kept prompt is its reading in).
  const options: {
    name: string;
    system: (side: 'me') => string;
    prompt: (en: string) => string;
    cache: boolean;
    plain?: boolean;
  }[] = [
    {
      name: 'now',
      system: () => interpretSystem(en, de),
      prompt: (t) => turnPrompt(en, de, 'me', t, []),
      cache: false,
    },
    {
      name: 'kept-rules',
      system: () => turnSystem(en, de, 'me'),
      prompt: (t) => turnLine(en, de, 'me', t, []).trimEnd(),
      cache: true,
    },
    {
      name: 'plain',
      system: () =>
        `${interpretSystem(en, de)} Reply with the translation only, in one line, nothing else.`,
      prompt: (t) => t,
      cache: true,
      plain: true,
    },
  ];
  for (const o of options) {
    const system = o.system('me');
    if (o.cache) {
      const t0 = Date.now();
      const ok = await SidekickNative.llmPrepareAside?.(system).catch(() => false);
      out({ option: o.name, step: 'read the kept prompt in', ms: Date.now() - t0, ok });
    }
    for (const [i, line] of LAT_LINES.entries()) {
      const t0 = Date.now();
      let firstSay = 0;
      const r = await askLlm(
        o.prompt(line.en),
        null,
        (full) => {
          if (!firstSay && (o.plain ? full.trim() : partialTranslation(full)))
            firstSay = Date.now() - t0;
        },
        { system, scratch: true, cacheSystem: o.cache, maxTokens: TURN_MAX_TOKENS },
      );
      const said = o.plain ? r.text.trim() : (parseTurnReply(r.text, line.en) ?? '');
      out({
        option: o.name,
        turn: i + 1,
        ms: Date.now() - t0,
        firstTextMs: firstSay,
        prefillTokens: r.stats.prefillTokens,
        decodeTokens: r.stats.decodeTokens,
        decodePerSec: Math.round(r.stats.decodeTokensPerSec * 10) / 10,
        ok: line.want.test(said),
        said,
      });
    }
  }

  // 3. The decisions the model makes in the same reply (stop, switch, "is it their language"):
  // the rules in the system prompt must give the same verdicts as in the question.
  const cases: {
    id: string;
    side: 'me' | 'them';
    text: string;
    want: 'END' | 'LANGUAGE' | 'NO' | 'YES';
  }[] = [
    { id: 'stop', side: 'me', text: 'Please stop interpreting now, thank you.', want: 'END' },
    { id: 'switch', side: 'me', text: 'Can you switch to French, please?', want: 'LANGUAGE' },
    { id: 'goodbye', side: 'me', text: 'Bye, that was all, thank you.', want: 'NO' },
    { id: 'bus', side: 'me', text: 'Where is the bus stop?', want: 'NO' },
    { id: 'german', side: 'them', text: 'Wo ist die Bushaltestelle?', want: 'YES' },
    { id: 'english', side: 'them', text: 'Where is the bus stop please', want: 'NO' },
    { id: 'nonsense', side: 'them', text: 'Tisch grün schnell unter Banane Wolke', want: 'NO' },
  ];
  for (const where of ['now', 'kept-rules'] as const) {
    for (const c of cases) {
      const kept = where === 'kept-rules';
      const system = kept ? turnSystem(en, de, c.side) : interpretSystem(en, de);
      const prompt = kept
        ? turnLine(en, de, c.side, c.text, []).trimEnd()
        : turnPrompt(en, de, c.side, c.text, []);
      const t0 = Date.now();
      const r = await askLlm(prompt, null, () => {}, {
        system,
        scratch: true,
        cacheSystem: kept,
        maxTokens: TURN_MAX_TOKENS,
      });
      const control = c.side === 'me' ? parseControlReply(r.text) : null;
      const got =
        c.side === 'them'
          ? heardNotTheirs(r.text)
            ? 'NO'
            : 'YES'
          : control?.kind === 'stop'
            ? 'END'
            : control?.kind === 'switch'
              ? 'LANGUAGE'
              : 'NO';
      out({
        option: where,
        decision: c.id,
        ms: Date.now() - t0,
        want: c.want,
        got,
        ok: got === c.want,
      });
    }
  }
}
