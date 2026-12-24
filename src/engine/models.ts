/** Files the app downloads, pinned by SHA-256 so a tampered or corrupt file is never loaded. */
export type ModelFile = {
  name: string;
  url: string;
  sha256: string;
  bytes: number;
  /** For .tar.bz2 archives and folders: the file, written last, that proves it is all there. */
  unpackedCheck?: string;
  /**
   * A model that is a folder of files, each fetched and checked by itself, in this order (see
   * modelFolder). `bytes` is then all of them together; `url` and `sha256` are the largest one's.
   */
  parts?: ModelFile[];
};

/**
 * A model folder whose files are fetched one by one from [base], a pinned Hugging Face revision.
 * The last of [files] proves the folder is complete, as the last file of an unpacked archive did,
 * so a phone that already has the folder from an archive never downloads it again.
 */
export function modelFolder(
  dir: string,
  base: string,
  files: { file: string; sha256: string; bytes: number }[],
): ModelFile {
  const parts = files.map(({ file, sha256, bytes }) => ({
    name: `${dir}/${file}`,
    url: `${base}/${file}`,
    sha256,
    bytes,
  }));
  const main = parts.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  return {
    name: dir,
    url: main.url,
    sha256: main.sha256,
    bytes: parts.reduce((n, f) => n + f.bytes, 0),
    unpackedCheck: parts[parts.length - 1].name,
    parts,
  };
}

/** Whether [f] arrives packed (it then needs room for the archive and what is in it). */
export const isArchive = (f: { unpackedCheck?: string; parts?: unknown[] }) =>
  !!f.unpackedCheck && !f.parts;

// Every Hugging Face file is pinned to a revision: a repository can replace a file under the same
// name (litert-community did so on 14 Dec 2026), and the checksum would then fail every new download.
const SHERPA = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';
const HF =
  'https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/0cf3bf1bda4b23e529296ca85ea8ba97807e027c';

export const MODEL_FILES = {
  gemmaGeneric: {
    name: 'gemma-4-E2B-it.litertlm',
    url: `${HF}/gemma-4-E2B-it.litertlm`,
    sha256: '181938105e0eefd105961417e8da75903eacda102c4fce9ce90f50b97139a63c',
    bytes: 2588147712,
  },
  gemmaTensorG5: {
    name: 'gemma-4-E2B-it_Google_Tensor_G5.litertlm',
    url: `${HF}/gemma-4-E2B-it_Google_Tensor_G5.litertlm`,
    sha256: '72d056066f34362adcecf6b76995de67ad899f6f33dfe9079593c1acd2984191',
    bytes: 3206299658,
  },
  gemmaTensorG6: {
    name: 'gemma-4-E2B-it_Google_Tensor_G6.litertlm',
    url: `${HF}/gemma-4-E2B-it_Google_Tensor_G6.litertlm`,
    // Checked against the Hugging Face file list, 25 Nov 2026.
    sha256: 'd6cbe8d625f4965a8c32565f65ae774d19598d0d967a4c2101a7e04988daaf58',
    bytes: 3453960202,
  },
  // Gemma 4 E4B (Apache-2.0): smarter, slower; Recommended on phones with 12 GB+ RAM.
  gemmaE4B: {
    name: 'gemma-4-E4B-it.litertlm',
    url: 'https://huggingface.co/litert-community/gemma-4-E4B-it-litert-lm/resolve/f254b5ba6e36f7d89cc7892e268e9877bc20f0a0/gemma-4-E4B-it.litertlm',
    sha256: '0b2a8980ce155fd97673d8e820b4d29d9c7d99b8fa6806f425d969b145bd52e0',
    bytes: 3659530240,
  },
  // Speech (sherpa-onnx). Small, CPU-only, always resident while listening.
  vad: {
    name: 'silero_vad_v6.2.3.onnx',
    url: 'https://raw.githubusercontent.com/snakers4/silero-vad/v6.2.3/src/silero_vad/data/silero_vad.onnx',
    sha256: '1a153a22f4509e292a94e67d6f9b85e8deb25b4988682b7e174c65279d8788e3',
    bytes: 2327524,
  },
  wakeWord: {
    name: 'sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2',
    url: `${SHERPA}/kws-models/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2`,
    sha256: 'f170013b4716e41b62b9bfd809687c207cef798ef9bc6534d524e17af9b6561a',
    bytes: 17626723,
    unpackedCheck: 'sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01/tokens.txt',
  },
  // Parakeet TDT 0.6B v2 (NVIDIA, CC BY 4.0), sherpa-onnx's int8 export. Its release archive was
  // replaced by a different model under the same name on 24 Dec 2026, so no new phone could finish
  // setup. These are the files of the archive the app was tested with (6fc4426b…, compared byte
  // for byte), at a revision that can't change. tokens.txt last: it proves the folder is complete.
  speechToText: modelFolder(
    'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8',
    'https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/resolve/84b478d541cdbf0c296a7ab5f1e20a6f8f998114',
    [
      {
        file: 'encoder.int8.onnx',
        sha256: '92a10bd9c23936ea0566c29f963bc57c2a5df4261b6a8921c39abea66557ca8b',
        bytes: 652282309,
      },
      {
        file: 'decoder.int8.onnx',
        sha256: '4d097bae3bac5c96018d5293ba39f1b657296102b142affda40378f38b020f41',
        bytes: 7257753,
      },
      {
        file: 'joiner.int8.onnx',
        sha256: '77a29f3e5ac7d37074e0af465391b80f314015d5b97f0f90c6c7767f1d56f428',
        bytes: 1739080,
      },
      {
        file: 'tokens.txt',
        sha256: 'ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d',
        bytes: 9384,
      },
    ],
  ),
  // Parakeet TDT 0.6B v3 (NVIDIA, CC BY 4.0): 25 European languages incl. English. Replaces v2 on
  // phones set to another of those languages (language-logic.ts). Must match SpeechEngine.kt AsrChoice.
  speechToTextMulti: {
    name: 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2',
    url: `${SHERPA}/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2`,
    sha256: '1495e91b59d7fc53ddca91f3431758ec99f8fa253fdb0e1e851be0f72b14b0f9',
    bytes: 487211443,
    unpackedCheck: 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/tokens.txt',
  },
  voiceprint: {
    name: '3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx',
    url: 'https://huggingface.co/csukuangfj/speaker-embedding-models/resolve/7829dca2f727a909e19d85983779c16db91a8f98/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx',
    sha256: '98daf9bcf1c8abf3db374fec4c27a5eda7c58705bb3f180d057b085a72a88bb5',
    bytes: 29596979,
  },
  // Sidekick's voice: Kyutai Pocket TTS 100M (CC BY 4.0) via sherpa-onnx. Optional: the system
  // voice speaks until it is downloaded (Wi-Fi only). No phonemizer, so no espeak-ng (GPL).
  voice: {
    name: 'sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2',
    url: `${SHERPA}/tts-models/sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2`,
    sha256: 'f4da7c7bd465f7b91e89191487fe90504396a51d6f0bcf94d0787633e2657293',
    bytes: 98337865,
    // Must match Voice.kt (DIR + the reference voice it reads).
    unpackedCheck: 'sherpa-onnx-pocket-tts-int8-2026-01-26/test_wavs/bria.wav',
  },
  // End of a spoken turn: Smart Turn v3.2 (pipecat-ai, BSD-2-Clause), pinned to a commit. The fp32
  // export (upstream names it "gpu"; it runs on the CPU). Optional: turns end on silence alone until
  // it is downloaded (Wi-Fi only). Must match SmartTurn.kt (FILE).
  smartTurn: {
    name: 'smart-turn-v3.2-gpu.onnx',
    url: 'https://huggingface.co/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-gpu.onnx',
    sha256: 'ab8dc64b88713f90b571c15b714bd1330e6c883cad8763dacf65c9376dc539be',
    bytes: 32411198,
  },
} satisfies Record<string, ModelFile>;

/** Fetched in the background once the speech models are in; the app works without them. */
export const OPTIONAL_SPEECH_FILES: ModelFile[] = [MODEL_FILES.voice, MODEL_FILES.smartTurn];

/**
 * EmbeddingGemma 2 text + vision: text and photos land in one vector space, so a typed question
 * finds a photo by what it shows. Same 270M text backbone as the text-only file, plus a 170M
 * vision encoder that loads only when a photo is embedded.
 */
export const EMBEDDER_FILE: ModelFile = {
  name: 'embeddinggemma-2-text-vision-440m.litertlm',
  url: 'https://huggingface.co/litert-community/embeddinggemma-2-text-vision-440m-litert-lm/resolve/538e6574db281b4fe17993a3212f10c73bd678c6/embeddinggemma-2-text-vision-440m.litertlm',
  sha256: '92dcbea108899e5d6e30d919b0744f90d9967e80c67a4ab5503ac16d54f62eb0',
  bytes: 387710976,
};

/** The required speech models with English speech-to-text (v2); see speechFilesFor. */
export const SPEECH_FILES: ModelFile[] = [
  MODEL_FILES.vad,
  MODEL_FILES.wakeWord,
  MODEL_FILES.speechToText,
  MODEL_FILES.voiceprint,
];

/** The speech-to-text file for a Parakeet build (language-logic.ts). */
export function speechToTextFile(model: 'parakeet-v2' | 'parakeet-v3'): ModelFile {
  return model === 'parakeet-v3' ? MODEL_FILES.speechToTextMulti : MODEL_FILES.speechToText;
}

/** Required speech models for a Parakeet build: only one speech-to-text file is downloaded. */
export function speechFilesFor(model: 'parakeet-v2' | 'parakeet-v3'): ModelFile[] {
  return SPEECH_FILES.map((f) => (f === MODEL_FILES.speechToText ? speechToTextFile(model) : f));
}

/**
 * PaddleOCR PP-OCRv6 small (Apache-2.0), PaddlePaddle's own ONNX exports, pinned to a commit:
 * text detection, text recognition, and the recognizer's config (its character list).
 */
const PPOCR = 'https://huggingface.co/PaddlePaddle';
export const OCR_FILES = {
  det: {
    name: 'pp-ocrv6-small-det.onnx',
    url: `${PPOCR}/PP-OCRv6_small_det_onnx/resolve/28fe5895c24fd108c19eb3e8479f4ab385fbfc62/inference.onnx`,
    sha256: 'd73e0058b7a8086bbd57f3d10b8bcd4ff95363f67e06e2762b5e814fe9c9410e',
    bytes: 9880512,
  },
  rec: {
    name: 'pp-ocrv6-small-rec.onnx',
    url: `${PPOCR}/PP-OCRv6_small_rec_onnx/resolve/b8f84f0b80c529de40b4fbb3544b84fa7233a513/inference.onnx`,
    sha256: '5435fd747c9e0efe15a96d0b378d5bd157e9492ed8fd80edf08f30d02fa24634',
    bytes: 21159378,
  },
  dict: {
    name: 'pp-ocrv6-small-rec.yml',
    url: `${PPOCR}/PP-OCRv6_small_rec_onnx/resolve/b8f84f0b80c529de40b4fbb3544b84fa7233a513/inference.yml`,
    sha256: 'ab078671bb49f06228eadccd34f1bb501e157f7a047095ffb943ba81512c77d1',
    bytes: 150579,
  },
} satisfies Record<string, ModelFile>;

/**
 * The fast live-frame embedder (Android): TinyCLIP ViT-39M/16 + Text-19M (MIT, © Microsoft;
 * Wu et al., ICCV 2023), trained on YFCC-15M. int8 ONNX exports of the authors' checkpoint
 * (the text model takes its token ids as numbers and casts them), and OpenAI CLIP's unpacked
 * byte-pair merge list for the tokenizer (MIT). Hosted as assets of this repo's `models-frames-1`
 * release. Optional: without them frames only get the slower EmbeddingGemma vector.
 * Must match FastEmbedder.kt (vision) and src/memory/clip-bpe.ts (merges).
 */
const FRAMES_RELEASE =
  'https://github.com/robert-whiteley/sidekick/releases/download/models-frames-1';
export const FAST_EMBED_FILES = {
  vision: {
    name: 'tinyclip-39m-vision-int8.onnx',
    url: `${FRAMES_RELEASE}/tinyclip-39m-vision-int8.onnx`,
    sha256: '512fce85f5835b31e717967b508ed3c962f9b0f52cbc299c6d272408f8027a30',
    bytes: 39393077,
  },
  text: {
    name: 'tinyclip-39m-text-int8.onnx',
    url: `${FRAMES_RELEASE}/tinyclip-39m-text-int8.onnx`,
    sha256: 'bc9de76586c7d9bd361c3ba65c34eeedd3f86f71c9b79062d698c0e179d0ab9f',
    bytes: 45017312,
  },
  merges: {
    name: 'clip-bpe-merges.txt',
    url: `${FRAMES_RELEASE}/clip-bpe-merges.txt`,
    sha256: '67603cfda2e032ad77b5f8808af37789d590db664b26df8705d2bf8b3c553fc8',
    bytes: 3194984,
  },
} satisfies Record<string, ModelFile>;

/**
 * Photo background edits: U²-Netp (Apache-2.0, Qin et al.), the 4.6 MB ONNX export rembg (MIT)
 * publishes. Downloaded the first time a background edit is asked for. Must match PhotoEdit.kt.
 */
export const PHOTO_SEG_FILE: ModelFile = {
  name: 'u2netp.onnx',
  url: 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx',
  sha256: '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
  bytes: 4574861,
};

/**
 * Erase an object: MI-GAN (MIT, Picsart AI Research), the authors' 28 MB ONNX pipeline (crops
 * around the mask, fills, blends back), pinned to a commit. Downloaded on first use.
 */
export const ERASE_FILE: ModelFile = {
  name: 'migan_pipeline_v2.onnx',
  url: 'https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan_pipeline_v2.onnx',
  sha256: '6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b',
  bytes: 28079181,
};

/**
 * Upscale 4x: Real-ESRGAN general x4v3 (BSD-3-Clause, Xintao Wang), an ONNX export pinned to a
 * commit; its 101 weights were checked equal to the official release's (ADR 0006).
 */
export const UPSCALE_FILE: ModelFile = {
  name: 'realesr-general-x4v3.onnx',
  url: 'https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/resolve/c6a971706797c7502945a2b4c4274fce4900d4ab/realesr-general-x4v3.onnx',
  sha256: '1940a93ee08283a0a7286183186357b1688fe9fa8ede74604b424586aaddf112',
  bytes: 4866417,
};

/**
 * Making pictures (optional download, ADR 0006): SDXS-512 (IDKiro, from DreamShaper / Stable
 * Diffusion 1.5; OpenRAIL licences whose use restrictions are in docs/picture-terms.md, which
 * the user agrees to before downloading) as an 8-bit GGUF, and TAESD (MIT, madebyollin), the
 * small image decoder. Both pinned to a commit. Must match ImageGen.kt (one step, 512 px).
 */
export const PICTURE_FILES = {
  model: {
    name: 'sdxs-512-tinySDdistilled_Q8_0.gguf',
    url: 'https://huggingface.co/concedo/sdxs-512-tinySDdistilled-GGUF/resolve/3144d898d61492f8382ffcabec055733fc5b2a0e/sdxs-512-tinySDdistilled_Q8_0.gguf',
    sha256: '409ab23582ee074c6b9d5395784fc0741b0599fb9d138686c69087c71678eb6a',
    bytes: 682847200,
  },
  decoder: {
    name: 'taesd.safetensors',
    url: 'https://huggingface.co/madebyollin/taesd/resolve/614f76814bbe30edbe2e627ace1c2234c81a2c0e/diffusion_pytorch_model.safetensors',
    sha256: 'db169d69145ec4ff064e49d99c95fa05d3eb04ee453de35824a6d0f325513549',
    bytes: 9793292,
  },
} satisfies Record<string, ModelFile>;

/** "1.2 / 2.6 GB (46%)" */
export function formatProgress(bytes: number, total: number): string {
  const gb = (n: number) => (n / 1e9).toFixed(1);
  if (total <= 0) return `${gb(bytes)} GB`;
  return `${gb(bytes)} / ${gb(total)} GB (${Math.floor((bytes / total) * 100)}%)`;
}

/** Model files earlier versions downloaded that are no longer used; deleted to free space. */
export const OBSOLETE_MODEL_PATHS = [
  'sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01-mobile',
  'sherpa-onnx-moonshine-tiny-en-quantized-2026-02-27',
  'sherpa-onnx-moonshine-base-en-quantized-2026-02-27',
  'silero_vad.onnx',
  'silero_vad_v5.onnx',
  'embeddinggemma-2-text-270m.litertlm',
  // The English speech archive, left over when a download or its unpacking was cut short.
  'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2',
  'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2.part',
];
