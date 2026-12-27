"""Where the wake word is still heard but the question after it is not, by level.

Phone, 27 Dec: a quiet laptop voice said "Hey Sidekick" and a question in one breath. The log had
`wake word heard` and then no line at all until the reply window closed. This runs the same models
with the app's settings (the wake-word spotter at 0.15; Silero VAD v6.2.3 at 0.5, speech from
0.15 s, 0.6 s of silence) on files, at falling speech levels over a steady room noise and through
what a laptop voice in a room goes through (WAYS), and counts:

  heard   the spotter fired and the voice detector made a line that ends after it (a question can follow)
  lost    the spotter fired and the voice detector made no line at all (the phone's log)
  other   the spotter fired, but the only lines ended before it (the question's own speech was missed)
  none    the spotter did not fire

  python wake_level.py MODELS_DIR [WAY ...]     # sherpa-onnx 2.0.2; default: all of WAYS

MODELS_DIR as for wake_noise.py (kokoro, the spotter, the VAD). Nothing is played or written.
"""
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import scipy.signal as ss
import sherpa_onnx as so

from wake_noise import ASKS, OWNERS, SEED, SR, WINDOW, rms, room

NOISES = [-75, -65]
LEVELS = [-30, -40, -50, -55, -60, -65]
# plain: a mild room. speaker: a small speaker's band (400 Hz to 4 kHz). far: a long echo with
# little direct sound. cleaned: a noise suppressor (spectral subtraction; a stand-in, not the
# phone's own). waited: 45 s of the room's noise before the words.
WAYS = ["plain", "speaker", "far", "cleaned", "waited"]
KEYWORDS = "▁HE Y ▁ SIDE K IC K :2.0 #0.15 @HEY_SIDEKICK/▁ SIDE K IC K :2.0 #0.15 @SIDEKICK"


def say(models, owner):
    k = f"{models}/kokoro-multi-lang-v1_0/"
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
        kokoro=so.OfflineTtsKokoroModelConfig(model=k + "model.onnx", voices=k + "voices.bin", tokens=k + "tokens.txt",
                                              data_dir=k + "espeak-ng-data", lexicon=k + "lexicon-us-en.txt"),
        num_threads=1)))
    out = []
    for text, _ in ASKS[:4]:
        a = tts.generate(text, sid=owner, speed=1.0)
        g = np.gcd(SR, a.sample_rate)
        out.append(ss.resample_poly(np.asarray(a.samples, np.float32), SR // g, a.sample_rate // g).astype(np.float32))
    return out


def far_room(rng):
    n = int(0.8 * SR)
    h = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    h /= np.sqrt(np.sum(h ** 2))
    h[0] += 0.3
    return h.astype(np.float32)


def suppress(x):
    """Spectral subtraction with the noise taken from the first second."""
    f, t, z = ss.stft(x, SR, nperseg=512)
    floor = np.mean(np.abs(z[:, : SR // 256]), axis=1, keepdims=True)
    gain = np.maximum(1 - 2 * floor / np.maximum(np.abs(z), 1e-12), 0.05)
    return ss.istft(z * gain, SR, nperseg=512)[1].astype(np.float32)


def listen(kws, vadcfg, x):
    """(where the spotter first fired, [(start, end)] of the voice detector's lines), in samples."""
    stream = kws.create_stream(KEYWORDS)
    vad = so.VoiceActivityDetector(vadcfg, buffer_size_in_seconds=30)
    wake, lines = -1, []
    for i in range(0, len(x) - WINDOW + 1, WINDOW):
        c = x[i:i + WINDOW]
        stream.accept_waveform(SR, c)
        while kws.is_ready(stream):
            kws.decode_stream(stream)
            if kws.get_result(stream):
                wake = i + WINDOW if wake < 0 else wake
                kws.reset_stream(stream)
        vad.accept_waveform(c)
        while not vad.empty():
            lines.append((vad.front.start, vad.front.start + len(vad.front.samples)))
            vad.pop()
    return wake, lines


def one_owner(job):
    models, owner, ways = job
    k = f"{models}/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01/"
    part = "epoch-12-avg-2-chunk-16-left-64"
    kws = so.KeywordSpotter(tokens=k + "tokens.txt", encoder=f"{k}encoder-{part}.int8.onnx",
                            decoder=f"{k}decoder-{part}.onnx", joiner=f"{k}joiner-{part}.int8.onnx",
                            num_threads=1, keywords_file=k + "test_wavs/test_keywords.txt", provider="cpu")
    cfg = so.VadModelConfig()
    cfg.silero_vad.model = f"{models}/silero_vad_v6.2.3.onnx"
    cfg.silero_vad.threshold = 0.5
    cfg.silero_vad.min_silence_duration = 0.6
    cfg.silero_vad.min_speech_duration = 0.15
    cfg.silero_vad.max_speech_duration = 25
    cfg.silero_vad.window_size = WINDOW
    cfg.sample_rate = SR
    cfg.num_threads = 1
    rng = np.random.default_rng(SEED + owner)
    near, away = room(rng), far_room(rng)
    band = ss.butter(4, [400, 4000], "bandpass", fs=SR, output="sos")
    seen = Counter()
    for dry in say(models, owner):
        for way in ways:
            speech = np.convolve(dry, away if way == "far" else near).astype(np.float32)
            if way == "speaker":
                speech = ss.sosfilt(band, speech).astype(np.float32)
            speech /= rms(speech)
            lead = np.zeros(int((45 if way == "waited" else 1.2) * SR), np.float32)
            clip = np.concatenate([lead, speech, np.zeros(2 * SR, np.float32)])
            hiss = rng.standard_normal(len(clip)).astype(np.float32)
            for noise in NOISES:
                for level in LEVELS:
                    x = clip * 10 ** (level / 20) + hiss * 10 ** (noise / 20)
                    wake, lines = listen(kws, cfg, suppress(x) if way == "cleaned" else x)
                    if wake < 0:
                        how = "none"
                    elif not lines:
                        how = "lost"
                    else:
                        how = "heard" if max(e for _, e in lines) > wake else "other"
                    seen[way, noise, level, how] += 1
    return seen


def main():
    models = sys.argv[1]
    ways = sys.argv[2:] or WAYS
    total = Counter()
    with ProcessPoolExecutor() as pool:
        for c in pool.map(one_owner, [(models, o, ways) for o in OWNERS]):
            total += c
    print("way | noise dBFS | speech dBFS | heard | lost | other | none")
    for way in ways:
        for noise in NOISES:
            for level in LEVELS:
                print(f"{way} | {noise} | {level} | " + " | ".join(str(total[way, noise, level, h]) for h in ("heard", "lost", "other", "none")))


if __name__ == "__main__":
    main()
