/**
 * The model files a bench needs, as the app downloads them (src/engine/models.ts and the
 * interpreter's speech files), with their SHA-256: written to MANIFEST for fetch.py.
 *   FILES=llm   Gemma 4 E2B, the app's chat model
 *   FILES=llm-step  bench only (docs/BENCH.md, "Models for task steps"): E2B beside the models a task
 *               step could use instead: E4B (the app's) and two small ones, from the same Hugging Face
 *               community, pinned to a commit: FunctionGemma 270M and Qwen3 0.6B
 *   FILES=stt   the app's speech-to-text for the interpreter bench's languages: Parakeet v2
 *               (English), v3 (European languages), Parakeet ja and Dolphin small (Arabic)
 *   FILES=stt-eu  only v3, the European languages (model-benches.yml bench=hearing)
 *   FILES=tts   bench only, for the made-up audio (gen_audio.py): Kokoro and Piper voices
 */
import { writeFileSync } from 'fs';

import { DOLPHIN_FILES, PARAKEET_JA_FILES } from '@/engine/interpreter';
import { MODEL_FILES, type ModelFile } from '@/engine/models';

jest.mock('../../modules/sidekick-native', () => ({}));
jest.mock('@/engine/downloads', () => ({}));
jest.mock('@/engine/llm', () => ({}));
jest.mock('@/engine/listen', () => ({}));
jest.mock('@/engine/settings', () => ({}));
jest.mock('expo-router', () => ({}));
jest.mock('expo-speech', () => ({}));

const SHERPA_TTS = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models';
const KOKORO = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0';
// Checked against the GitHub release digests (sherpa-onnx) and the release files' sizes, 29 Nov.
const TTS: ModelFile[] = [
  {
    name: 'kokoro-multi-lang-v1_0.tar.bz2',
    url: `${SHERPA_TTS}/kokoro-multi-lang-v1_0.tar.bz2`,
    sha256: '60703707bc05ccd48d60e1eb723f38b07d6e474795a0b6a588d7220400e0f7a4',
    bytes: 349886476,
    unpackedCheck: 'kokoro-multi-lang-v1_0/tokens.txt',
  },
  {
    name: 'vits-piper-de_DE-thorsten-medium.tar.bz2',
    url: `${SHERPA_TTS}/vits-piper-de_DE-thorsten-medium.tar.bz2`,
    sha256: '50487d9c95fdf2191f31d2588569381063ba1591dcd4c7d4bdd30f12b2191714',
    bytes: 67214254,
    unpackedCheck: 'vits-piper-de_DE-thorsten-medium/tokens.txt',
  },
  {
    name: 'kokoro-onnx/kokoro-v1.0.onnx',
    url: `${KOKORO}/kokoro-v1.0.onnx`,
    sha256: '7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5',
    bytes: 325532387,
  },
  {
    name: 'kokoro-onnx/voices-v1.0.bin',
    url: `${KOKORO}/voices-v1.0.bin`,
    sha256: 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d',
    bytes: 28214398,
  },
];

const SMALL: ModelFile[] = [
  {
    name: 'functiongemma-270m.litertlm',
    url: 'https://huggingface.co/litert-community/functiongemma-mobile-actions_q8_ekv1024.litertlm/resolve/5683618019f1025f4dd567d26f58dc0ebb6244f2/mobile-actions_q8_ekv1024.litertlm',
    sha256: '92109695f911d1872fa8ae07c1e3ff0ed70f2c3d1690d410ec6db8587c2ab409',
    bytes: 284426240,
  },
  {
    name: 'qwen3-0.6b.litertlm',
    url: 'https://huggingface.co/litert-community/Qwen3-0.6B/resolve/8d42ab5f1db14cad987fac57aeb17d070f9e180d/Qwen3-0.6B.litertlm',
    sha256: 'c5f39b4191926786c3e6668b62af4d6eb15248dfc7a5348252a9b406f33f2108',
    bytes: 613722264,
  },
];

const SETS: Record<string, ModelFile[]> = {
  llm: [MODEL_FILES.gemmaGeneric],
  'llm-step': [MODEL_FILES.gemmaGeneric, MODEL_FILES.gemmaE4B, ...SMALL],
  stt: [
    MODEL_FILES.speechToText,
    MODEL_FILES.speechToTextMulti,
    ...PARAKEET_JA_FILES,
    ...DOLPHIN_FILES,
  ],
  'stt-eu': [MODEL_FILES.speechToTextMulti],
  tts: TTS,
};

test('files', () => {
  const set = SETS[process.env.FILES ?? ''];
  if (!set) throw new Error(`FILES must be one of ${Object.keys(SETS).join(', ')}`);
  // A model folder is fetched file by file, as in the app.
  const files = set.flatMap((f) => f.parts ?? [f]);
  writeFileSync(process.env.MANIFEST ?? 'manifest.json', JSON.stringify(files, null, 1));
});
