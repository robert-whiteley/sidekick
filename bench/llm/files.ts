/**
 * The model files a bench needs, as the app downloads them (src/engine/models.ts and the
 * interpreter's speech files), with their SHA-256: written to MANIFEST for fetch.py.
 *   FILES=llm   Gemma 4 E2B, the app's chat model
 *   FILES=stt   the app's speech-to-text for the interpreter bench's languages: Parakeet v2
 *               (English), v3 (European languages), Parakeet ja and Dolphin small (Arabic)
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

const SETS: Record<string, ModelFile[]> = {
  llm: [MODEL_FILES.gemmaGeneric],
  stt: [
    MODEL_FILES.speechToText,
    MODEL_FILES.speechToTextMulti,
    ...PARAKEET_JA_FILES,
    ...DOLPHIN_FILES,
  ],
  tts: TTS,
};

test('files', () => {
  const set = SETS[process.env.FILES ?? ''];
  if (!set) throw new Error(`FILES must be one of ${Object.keys(SETS).join(', ')}`);
  writeFileSync(process.env.MANIFEST ?? 'manifest.json', JSON.stringify(set, null, 1));
});
