#!/usr/bin/env node
/* global Module */
/**
 * Times the Bergamot translation engine (browsermt/bergamot-translator, MPL-2.0, built to
 * WebAssembly) on made-up travel sentences, to decide whether it can replace Gemma for the
 * interpreter's translation (docs/research/offline-translation.md). Run by
 * .github/workflows/bergamot-spike.yml; nothing here ships in the app.
 *
 *   node scripts/bergamot-bench.js <folder with bergamot-translator-worker.{js,wasm}> <model folder> <pair, e.g. enes> [runs]
 *
 * The model folder holds the unpacked files of one Firefox Translations model:
 * model.<pair>.intgemm.alphas.bin, lex.50.50.<pair>.s2t.bin and vocab.<xxyy>.spm.
 */
const fs = require('fs');
const path = require('path');

const [dir, models, pair, runsArg] = process.argv.slice(2);
if (!dir || !models || !pair) {
  console.error('usage: bergamot-bench.js <wasm folder> <model folder> <pair> [runs]');
  process.exit(2);
}
const RUNS = Number(runsArg || 3);
const SENTENCES = {
  en: [
    'Where is the nearest pharmacy?',
    'Could you tell me how to get to the train station from here?',
    'We would like a table for four people at eight o clock, please.',
    'My phone battery is almost empty and I need to charge it.',
    'The doctor said I should rest for three days and drink a lot of water.',
    'How much does the ticket to the museum cost for a child?',
    'I am allergic to peanuts, so please do not put any in my food.',
    'The bus was late because of the heavy rain this morning.',
    'Can you recommend a quiet hotel near the old town?',
    'Please call a taxi, we are in a hurry.',
  ],
};

const wasmBinary = fs.readFileSync(path.join(dir, 'bergamot-translator-worker.wasm'));
const runtime = fs.readFileSync(path.join(dir, 'bergamot-translator-worker.js'), 'utf8');
const t0 = Date.now();
global.Module = { wasmBinary, onRuntimeInitialized };
eval.call(global, runtime);

function load(file, alignment) {
  const bytes = new Int8Array(fs.readFileSync(path.join(models, file)));
  const mem = new Module.AlignedMemory(bytes.byteLength, alignment);
  mem.getByteArrayView().set(bytes);
  return mem;
}

async function onRuntimeInitialized() {
  const initMs = Date.now() - t0;
  const files = fs.readdirSync(models);
  const find = (re) => files.find((f) => re.test(f));
  const t1 = Date.now();
  const modelMem = load(find(/^model\..*\.bin$/), 256);
  const lexMem = load(find(/^lex\..*\.bin$/), 64);
  const vocabs = new Module.AlignedMemoryList();
  vocabs.push_back(load(find(/^vocab\..*\.spm$/), 64));
  const service = new Module.BlockingService({ cacheSize: 0 });
  const config = [
    'beam-size: 1',
    'normalize: 1.0',
    'word-penalty: 0',
    'max-length-break: 128',
    'mini-batch-words: 1024',
    'workspace: 128',
    'max-length-factor: 2.0',
    'skip-cost: true',
    'gemm-precision: int8shiftAll',
  ].join('\n');
  const model = new Module.TranslationModel(config, modelMem, lexMem, vocabs, null);
  const loadMs = Date.now() - t1;
  const src = SENTENCES[pair.slice(0, 2)] || SENTENCES.en;
  const times = [];
  let last = [];
  for (let r = 0; r < RUNS; r++) {
    // One sentence per call, as a conversation turn would be translated.
    for (const s of src) {
      const input = new Module.VectorString();
      input.push_back(s);
      const options = new Module.VectorResponseOptions();
      options.push_back({ qualityScores: false, alignment: false, html: false });
      const t = Date.now();
      const out = service.translate(model, input, options);
      times.push(Date.now() - t);
      if (r === 0) last.push(out.get(0).getTranslatedText());
      input.delete();
      options.delete();
      out.delete();
    }
  }
  times.sort((a, b) => a - b);
  const q = (p) => times[Math.min(times.length - 1, Math.floor(p * times.length))];
  console.log(
    JSON.stringify({
      pair,
      runtimeInitMs: initMs,
      modelLoadMs: loadMs,
      sentences: times.length,
      medianMs: q(0.5),
      p90Ms: q(0.9),
      maxMs: times[times.length - 1],
      firstCallMs: null,
    }),
  );
  last.forEach((l, i) => console.log(`${src[i]}  =>  ${l}`));
}
