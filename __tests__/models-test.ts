import { CANARY_FILE } from '@/engine/interpreter';
import { spaceNeeded } from '@/engine/storage';
import { EMBEDDER_FILE, formatProgress, MODEL_FILES, OBSOLETE_MODEL_PATHS } from '@/engine/models';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

test('every downloadable file has a pinned SHA-256 and size', () => {
  for (const f of Object.values(MODEL_FILES)) {
    expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(f.bytes).toBeGreaterThan(0);
    expect(f.url.startsWith('https://')).toBe(true);
    // Saved under f.name, which may add a version tag upstream leaves out (Silero ships every version as silero_vad.onnx).
    const upstream = f.url.slice(f.url.lastIndexOf('/') + 1);
    // A folder's address is its largest file's; its parts are checked below.
    if ('parts' in f && f.parts) continue;
    expect([f.name, f.name.replace(/_v[\d.]+(?=\.onnx$)/, '')]).toContain(upstream);
  }
  expect(OBSOLETE_MODEL_PATHS).not.toContain(MODEL_FILES.vad.name);
});

test('every model folder comes from a revision that cannot change', () => {
  for (const f of [MODEL_FILES.speechToTextMulti, MODEL_FILES.voice, CANARY_FILE]) {
    for (const p of f.parts!) {
      expect(p.name.startsWith(`${f.name}/`)).toBe(true);
      expect(p.url).toMatch(/^https:\/\/huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\/[\w./]+$/);
      expect(p.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(f.bytes).toBe(f.parts!.reduce((n, p) => n + p.bytes, 0));
  }
  // What the old archives proved themselves with: phones that have them download nothing.
  expect(MODEL_FILES.speechToTextMulti.unpackedCheck).toMatch(/v3-int8\/tokens\.txt$/);
  expect(MODEL_FILES.voice.unpackedCheck).toMatch(/\/test_wavs\/bria\.wav$/);
  expect(CANARY_FILE.unpackedCheck).toMatch(/\/tokens\.txt$/);
});

test('no speech file that setup needs sits where it can be replaced under the same name', () => {
  const stt = MODEL_FILES.speechToText;
  expect(stt.parts!.map((p) => p.name.split('/')[1])).toEqual([
    'encoder.int8.onnx',
    'decoder.int8.onnx',
    'joiner.int8.onnx',
    'tokens.txt',
  ]);
  for (const p of stt.parts!) {
    expect(p.url).toMatch(/^https:\/\/huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\/[\w.]+$/);
    expect(p.sha256).toMatch(/^[0-9a-f]{64}$/);
  }
  // What the setup page and the mobile-data card add up.
  expect(stt.bytes).toBe(661288526);
  expect(spaceNeeded([stt])).toBe(stt.bytes);
  // A phone that has the folder from the old archive has the model: the check file is the same.
  expect(stt.unpackedCheck).toBe('sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/tokens.txt');
});

test('formatProgress', () => {
  expect(formatProgress(1.2e9, 2.6e9)).toBe('1.2 / 2.6 GB (46%)');
  expect(formatProgress(5e8, -1)).toBe('0.5 GB');
});

test('the embedder is the text+vision file and the old text-only file is cleaned up', () => {
  expect(EMBEDDER_FILE.name).toBe('embeddinggemma-2-text-vision-440m.litertlm');
  expect(EMBEDDER_FILE.url.endsWith(`/${EMBEDDER_FILE.name}`)).toBe(true);
  expect(EMBEDDER_FILE.sha256).toMatch(/^[0-9a-f]{64}$/);
  expect(OBSOLETE_MODEL_PATHS).toContain('embeddinggemma-2-text-270m.litertlm');
  expect(OBSOLETE_MODEL_PATHS).not.toContain(EMBEDDER_FILE.name);
});
