"""Wake-word asks in noise and with someone talking over the owner, through the app's own mic path.

The phone test of 1 Dec (docs/phone-results-2026-12-01.md) lost every "Hey Sidekick, ..." ask at
white-noise level 0.4 (0/3) and every ask with another voice talking over it (0/3). This bench
rebuilds both on the laptop and runs them the way MicLoop.kt does: the sherpa-onnx keyword spotter
(gigaspeech 3.3M, the app's keyword lines), Silero VAD v6.2.3 with the app's settings, Parakeet TDT
0.6B v2 int8 on each line, the transcript check for a wake word the spotter missed
(WakeCut.startsWithWake / callInside), and the owner's-voice check (CAM++, OwnerAsk floors). Same
model files and sherpa-onnx version (2.0.2) as the app.

  python wake_noise.py gen  OUT_DIR MODELS_DIR     # sherpa-onnx 1.12.x (TTS, see README)
  python wake_noise.py run  OUT_DIR MODELS_DIR VARIANT [VARIANT ...]   # sherpa-onnx 2.0.2

Variants (comma-joined flags): base (the app before this bench); t15 (the spotter's threshold
0.15 instead of 0.25, wake-word.ts); win (the owner check over windows of a line that called
Sidekick, OwnerWindows.kt); new = t15,win (the app now); dn (GTCRN speech enhancement in front of
the spotter, the VAD and speech-to-text: tried and dropped, it lost asks in every noise).

MODELS_DIR holds silero_vad_v6.2.3.onnx, campp.onnx (3D-Speaker CAM++ voxceleb), gtcrn_simple.onnx,
sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01, sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 and
vits-piper-en_US-libritts_r-medium. Audio is regenerated from the seed, never committed.
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf

SR = 16000
WINDOW = 512
SEED = 11
# Owners and the people talking over them are Kokoro v1.0 voices; the babble is Piper LibriTTS-R.
OWNERS = [16, 9, 21, 13, 2, 27]  # am_michael, af_sarah, bf_emma, am_eric, af_bella, bm_lewis
OTHERS = [14, 6, 23, 15, 20, 26]  # am_fenrir, af_nicole, bf_lily, am_liam, bf_alice, ...
BABBLE = [310, 333, 420, 512, 640]
ASKS = [
    ("Hey Sidekick, what time is it?", "time"),
    ("Hey Sidekick, what is the capital of Australia?", "australia"),
    ("Hey Sidekick, set a timer for five minutes.", "timer"),
    ("Hey Sidekick, what's the weather like tomorrow?", "weather"),
    ("Hey Sidekick, convert three miles to kilometres.", "kilomet"),
    ("Sidekick, who wrote Hamlet?", "hamlet"),
]
# Enrolment: the owner's voice taught from clean asks (as the app learns it from wake-word asks).
ENROL = ["Hey Sidekick, remind me to call the dentist.", "Hey Sidekick, how far is the moon?",
         "Hey Sidekick, play some music."]
# Another person talking over the owner, and lines that must not wake Sidekick (near misses too).
TALK = [
    "Did you see the football results last night, they were absolutely unbelievable honestly.",
    "I think we should get the train at half past nine and then walk from the station.",
    "The shop on the corner has closed again, so I went to the supermarket instead today.",
    "My sister is coming over on Sunday and she wants to bring the dog with her as well.",
]
NEAR = [
    "Hey, sidekicks are useful in films.", "He was a sidekick in that old show.",
    "Hey psychic, tell me my future.", "That was a sick kick from the goalkeeper.",
    "Hey Siri, what time is it?", "Okay Google, set a timer.", "Side by side we kicked the ball.",
    "Hey sweetie, pick up some milk.", "I need a new set of kitchen knives.", "Hey Ricky, see you later.",
]
NOISES = ["white", "babble", "pink"]
# White noise at the phone test's levels sat about here, relative to the voice (0.15 worked, 0.4 not).
SNRS = [10, 5, 0, -5]
# Conditions where the asks are also checked against another owner's voice (false accepts).
IMPOSTOR_CONDS = {"clean", "babble5", "over0"}


def rms(x):
    return float(np.sqrt(np.mean(x ** 2) + 1e-12))


def room(rng, rt60=0.3):
    n = int(rt60 * SR)
    t = np.arange(n) / SR
    tail = rng.standard_normal(n) * np.exp(-6.9 * t / rt60)
    tail[: int(0.003 * SR)] = 0
    h = 0.3 * tail / np.sqrt(np.sum(tail ** 2))
    h[0] = 1.0
    return h.astype(np.float32)


def pink(rng, n):
    f = np.fft.rfftfreq(n, 1 / SR)
    spec = (rng.standard_normal(len(f)) + 1j * rng.standard_normal(len(f))) / np.sqrt(np.maximum(f, 20))
    return np.fft.irfft(spec, n).astype(np.float32)


# ---------------------------------------------------------------- dataset


def gen(out, models):
    import scipy.signal as ss
    import sherpa_onnx as so

    p = f"{models}/vits-piper-en_US-libritts_r-medium/"
    piper = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
        vits=so.OfflineTtsVitsModelConfig(model=p + "en_US-libritts_r-medium.onnx", tokens=p + "tokens.txt",
                                          data_dir=p + "espeak-ng-data"), num_threads=6)))
    k = f"{models}/kokoro-multi-lang-v1_0/"
    kokoro = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
        kokoro=so.OfflineTtsKokoroModelConfig(model=k + "model.onnx", voices=k + "voices.bin", tokens=k + "tokens.txt",
                                              data_dir=k + "espeak-ng-data", lexicon=k + "lexicon-us-en.txt"),
        num_threads=6)))

    def say(sid, text, tts=kokoro):
        a = tts.generate(text, sid=sid, speed=1.0)
        x = np.asarray(a.samples, dtype=np.float32)
        g = np.gcd(SR, a.sample_rate)
        x = ss.resample_poly(x, SR // g, a.sample_rate // g).astype(np.float32)
        env = np.convolve(np.abs(x), np.ones(160) / 160, mode="same")
        on = np.where(env > np.max(env) * 0.01)[0]
        x = x[on[0]:on[-1] + 1]
        return x / rms(x) * 10 ** (-26 / 20)  # speech at -26 dBFS RMS

    rng = np.random.default_rng(SEED)
    os.makedirs(out, exist_ok=True)
    lead, tail = int(1.2 * SR), int(2.0 * SR)
    babble_lines = TALK + [a for a, _ in ASKS[:2]] + NEAR[:4]
    babble = []
    for v in BABBLE:
        track = np.concatenate([np.concatenate([say(v, babble_lines[rng.integers(len(babble_lines))], piper),
                                                np.zeros(int(rng.uniform(0.1, 0.4) * SR), np.float32)])
                                for _ in range(10)])
        babble.append(track)
    blen = min(len(b) for b in babble)
    babble = sum(b[:blen] / rms(b[:blen]) for b in babble).astype(np.float32)

    def noise(kind, n):
        if kind == "white":
            return rng.standard_normal(n).astype(np.float32)
        if kind == "pink":
            return pink(rng, n)
        s = int(rng.integers(0, blen - n))
        return babble[s:s + n].copy()

    clips = []

    def put(name, audio, meta):
        sf.write(f"{out}/{name}.wav", np.clip(audio, -1, 1), SR, subtype="PCM_16")
        clips.append({"name": name, **meta})

    for oi, o in enumerate(OWNERS):
        for k, text in enumerate(ENROL):
            put(f"enrol_{o}_{k}", say(o, text), {"kind": "enrol", "owner": o})
        h = room(rng)
        for ai, (text, key) in enumerate(ASKS):
            speech = np.convolve(say(o, text), h)[: None].astype(np.float32)
            base = np.concatenate([np.zeros(lead, np.float32), speech, np.zeros(tail, np.float32)])
            put(f"ask_{o}_{ai}_clean", base, {"kind": "ask", "owner": o, "key": key, "cond": "clean"})
            for nk in NOISES:
                for snr in SNRS:
                    nz = noise(nk, len(base))
                    nz = nz / rms(nz) * rms(speech) / 10 ** (snr / 20)
                    put(f"ask_{o}_{ai}_{nk}{snr}", base + nz,
                        {"kind": "ask", "owner": o, "key": key, "cond": f"{nk}{snr}"})
            # Another person talking over the whole ask, starting first (the phone test's case),
            # at the same level and 3 dB louder.
            other = OTHERS[(oi + ai) % len(OTHERS)]
            talk = np.convolve(say(other, TALK[(oi + ai) % len(TALK)]), room(rng)).astype(np.float32)
            start = int(0.4 * SR)
            for rel in (0, 3):
                mix = base.copy()
                if len(mix) < start + len(talk):
                    mix = np.concatenate([mix, np.zeros(start + len(talk) - len(mix), np.float32)])
                t = talk / rms(talk) * rms(speech) * 10 ** (rel / 20)
                mix[start:start + len(t)] += t
                put(f"ask_{o}_{ai}_over{rel}", mix,
                    {"kind": "ask", "owner": o, "key": key, "cond": f"over{rel}", "other": other})
    # Negatives: others saying near misses and plain talk, clean and in noise (false wakes).
    for i, text in enumerate(NEAR + TALK):
        v = OTHERS[i % len(OTHERS)]
        speech = np.convolve(say(v, text), room(rng)).astype(np.float32)
        base = np.concatenate([np.zeros(lead, np.float32), speech, np.zeros(tail, np.float32)])
        put(f"neg_{i}_clean", base, {"kind": "neg", "cond": "clean", "other": v})
        for nk in NOISES:
            nz = noise(nk, len(base))
            put(f"neg_{i}_{nk}5", base + nz / rms(nz) * rms(speech) / 10 ** 0.25,
                {"kind": "neg", "cond": f"{nk}5", "other": v})
    # Noise alone, 60 s of each at a speech-like level: any wake here is false.
    for nk in NOISES:
        nz = noise(nk, 60 * SR) if nk != "babble" else babble[: 60 * SR].copy()
        put(f"noise_{nk}", nz / rms(nz) * 10 ** (-26 / 20), {"kind": "noise", "cond": nk})
    with open(f"{out}/clips.json", "w") as f:
        json.dump(clips, f, indent=1)
    print(f"{len(clips)} clips in {out}")


# ---------------------------------------------------------------- the app's wake-word text checks (WakeCut.kt)


def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s.lower())).strip()


def dist(a, b):
    prev = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] != b[j - 1]))
        prev = cur
    return prev[len(b)]


def close(a, b):
    return bool(a) and (a == b or (len(b) >= 6 and dist(a, b) <= 2))


def is_wake(word, nxt, third, last="sidekick"):
    w = norm(word).replace(" ", "")
    if close(w, last):
        return 1
    if nxt is None:
        return 0
    two = w + norm(nxt).replace(" ", "")
    if close(two, last):
        return 2
    if third is not None and len(two) < len(last) and close(two + norm(third).replace(" ", ""), last):
        return 3
    return 0


def wake_end(words, within):
    for i in range(min(within, len(words))):
        n = is_wake(words[i], words[i + 1] if i + 1 < len(words) else None, words[i + 2] if i + 2 < len(words) else None)
        if n:
            return i + n
    return -1


def starts_with_wake(raw, phrase="hey sidekick"):
    n = norm(raw)
    if n.startswith(phrase) or n.startswith("sidekick"):
        return True
    words = [w for w in raw.split() if norm(w)]
    return wake_end(words, 2) >= 0


def call_inside(words):
    for i in range(1, len(words)):
        if not is_wake(words[i], words[i + 1] if i + 1 < len(words) else None, words[i + 2] if i + 2 < len(words) else None):
            continue
        if norm(words[i - 1]) == "hey" and i - 1 > 0:
            return i - 1
        if i - 1 == 0 and norm(words[0]) == "hey":
            continue
        if re.search(r"[.!?…]['\"”’)]*$", words[i - 1]):
            return i
    return -1


def strip(raw):
    words = raw.split()
    e = wake_end(words, 4)
    return " ".join(words[e:] if e >= 0 else words)


# ---------------------------------------------------------------- the app's mic path


class Pipeline:
    KEYWORDS = "▁HE Y ▁ SIDE K IC K :2.0 #0.25 @HEY_SIDEKICK/▁ SIDE K IC K :2.0 #0.25 @SIDEKICK"

    def __init__(self, models, flags):
        import sherpa_onnx as so

        self.so = so
        self.flags = flags
        self.models = models

        k = f"{models}/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01/"
        self.kws = so.KeywordSpotter(
            tokens=k + "tokens.txt", encoder=k + "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
            decoder=k + "decoder-epoch-12-avg-2-chunk-16-left-64.onnx",
            joiner=k + "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx", num_threads=1,
            keywords_file=self._kwfile(k), provider="cpu")
        # m05: a second spotter at threshold 0.05 whose fires ("maybe") are the only untagged lines
        # read for a missed wake word; "none": untagged lines are never read (the app before); "own": only lines in the owner's voice are read.
        self.maybe_kws = None
        m = self.flag_num("m")
        if m:
            mk = f"{k}/sidekick-keywords-m{m:02d}.txt"
            with open(mk, "w") as f:
                f.write(self.KEYWORDS.replace("#0.25", "#%.2f" % (m / 100)).replace("/", "\n") + "\n")
            self.maybe_kws = so.KeywordSpotter(
                tokens=k + "tokens.txt", encoder=k + "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
                decoder=k + "decoder-epoch-12-avg-2-chunk-16-left-64.onnx",
                joiner=k + "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx", num_threads=1,
                keywords_file=mk, provider="cpu")
        self.checks = 0  # untagged lines read for the wake word
        p = f"{models}/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/"
        self.asr = so.OfflineRecognizer.from_transducer(
            encoder=p + "encoder.int8.onnx", decoder=p + "decoder.int8.onnx", joiner=p + "joiner.int8.onnx",
            tokens=p + "tokens.txt", model_type="nemo_transducer", num_threads=4, sample_rate=SR, feature_dim=80)
        self.spk = so.SpeakerEmbeddingExtractor(so.SpeakerEmbeddingExtractorConfig(model=f"{models}/campp.onnx", num_threads=2))
        self.vadcfg = so.VadModelConfig()
        self.vadcfg.silero_vad.model = f"{models}/silero_vad_v6.2.3.onnx"
        self.vadcfg.silero_vad.threshold = (self.flag_num("v") or 50) / 100  # v35: VAD threshold 0.35
        self.vadcfg.silero_vad.min_silence_duration = 0.6
        self.vadcfg.silero_vad.min_speech_duration = 0.3
        self.vadcfg.silero_vad.max_speech_duration = 25
        self.vadcfg.silero_vad.window_size = WINDOW
        self.vadcfg.sample_rate = SR
        self.vadcfg.num_threads = 1

    def flag_num(self, letter):
        """The number in a flag like t15 or v35, or 0."""
        for f in self.flags:
            if len(f) == 3 and f[0] == letter and f[1:].isdigit():
                return int(f[1:])
        return 0

    def _kwfile(self, k):
        t = self.flag_num("t")  # t15: spotter threshold 0.15, t05: 0.05 (default 0.25)
        path = f"{k}/sidekick-keywords-{'t%02d' % t if t else 'base'}.txt"
        words = self.KEYWORDS.replace("#0.25", "#%.2f" % (t / 100)) if t else self.KEYWORDS
        with open(path, "w") as f:
            f.write(words.replace("/", "\n") + "\n")
        return path

    def denoiser(self):
        so = self.so
        cfg = so.OnlineSpeechDenoiserConfig(model=so.OfflineSpeechDenoiserModelConfig(
            gtcrn=so.OfflineSpeechDenoiserGtcrnModelConfig(model=f"{self.models}/gtcrn_simple.onnx"), num_threads=1))
        return so.OnlineSpeechDenoiser(cfg)

    def voiceprint(self, audio):
        s = self.spk.create_stream()
        s.accept_waveform(SR, audio)
        s.input_finished()
        if not self.spk.is_ready(s):
            return None
        v = np.array(self.spk.compute(s), np.float32)
        return v / (np.linalg.norm(v) + 1e-9)

    def words(self, audio):
        pad = max(0, int(1.0 * SR) - len(audio))
        s = self.asr.create_stream()
        s.accept_waveform(SR, np.concatenate([audio, np.zeros(pad, np.float32)]) if pad else audio)
        self.asr.decode_stream(s)
        r = s.result
        toks, ts = list(r.tokens), list(r.timestamps)
        out = []
        for t, at in zip(toks, ts):
            if t.startswith(" ") or not out:
                out.append([t.strip(), at])
            else:
                out[-1][0] += t
        return [(w, a) for w, a in out if w], r.text.strip()

    def stream(self, audio):
        """(lines, wakes): VAD lines as (start, end, samples), and where the spotter fired."""
        dn = self.denoiser() if "dn" in self.flags else None
        if dn is not None:
            # The denoiser's output lags its input by a frame or two; the app feeds what it gives.
            parts = []
            for i in range(0, len(audio) - WINDOW + 1, WINDOW):
                parts.append(np.asarray(dn.run(audio[i:i + WINDOW], SR).samples, np.float32))
            parts.append(np.asarray(dn.flush().samples, np.float32))
            audio = np.concatenate(parts)
        ks = self.kws.create_stream()
        mks = self.maybe_kws.create_stream() if self.maybe_kws else None
        self.maybes = []
        vad = self.so.VoiceActivityDetector(self.vadcfg, buffer_size_in_seconds=120)
        wakes, lines = [], []
        fed = 0
        for i in range(0, len(audio) - WINDOW + 1, WINDOW):
            chunk = audio[i:i + WINDOW]
            ks.accept_waveform(SR, chunk)
            while self.kws.is_ready(ks):
                self.kws.decode_stream(ks)
                if self.kws.get_result(ks):
                    wakes.append(i + WINDOW)
                    self.kws.reset_stream(ks)
            if mks is not None:
                mks.accept_waveform(SR, chunk)
                while self.maybe_kws.is_ready(mks):
                    self.maybe_kws.decode_stream(mks)
                    if self.maybe_kws.get_result(mks):
                        self.maybes.append(i + WINDOW)
                        self.maybe_kws.reset_stream(mks)
            vad.accept_waveform(chunk)
            fed = i + WINDOW
            while not vad.empty():
                lines.append((vad.front.start, vad.front.start + len(vad.front.samples)))
                vad.pop()
        vad.flush()
        while not vad.empty():
            lines.append((vad.front.start, vad.front.start + len(vad.front.samples)))
            vad.pop()
        return audio, lines, wakes

    def owner_sim(self, audio, owner):
        """The owner check's similarity: the whole line, or (win) the best window of it."""
        whole = self.voiceprint(audio)
        best = float(np.dot(whole, owner)) if whole is not None else -1.0
        if "win" in self.flags:
            for a, b in owner_windows(len(audio)):
                v = self.voiceprint(audio[a:b])
                if v is not None:
                    best = max(best, float(np.dot(v, owner)))
        return best

    def ask(self, audio, owner):
        """What the app would do with this audio: the question it takes (or None), and why."""
        audio, lines, wakes = self.stream(audio)
        preroll = int(0.4 * SR)
        last_end = 0
        for (s, e) in lines:
            frm = max(last_end, s - preroll)
            last_end = e
            clip = audio[frm:e]
            if len(clip) < int(0.25 * SR):
                continue
            # WakeCut.tag: the spotter fired inside the line (or up to 1 s after it ended).
            wake = next((w for w in wakes if s < w <= e + SR), None)
            if wake is None and ("none" in self.flags or (self.maybe_kws and not any(s < w <= e + SR for w in self.maybes))):
                continue
            if wake is None and "own" in self.flags and owner is not None:
                # own: only a line in the owner's voice is read for a missed wake word.
                if self.owner_sim(clip, owner) < (0.30 if len(clip) >= 1.5 * SR else 0.20):
                    continue
            if wake is None:
                self.checks += 1
            words, raw = self.words(clip)
            if not raw:
                continue
            ws = [w for w, _ in words]
            if wake is not None:
                after = (wake - frm) / SR
                cut = -1
                for i in range(len(ws)):
                    if words[i][1] > after:
                        break
                    n = is_wake(ws[i], ws[i + 1] if i + 1 < len(ws) else None, ws[i + 2] if i + 2 < len(ws) else None)
                    if n:
                        cut = i + n
                said = " ".join(ws[cut:]) if cut >= 0 else strip(raw)
                how = "spotter"
            elif starts_with_wake(raw):
                said, how = strip(raw), "transcript"
            elif call_inside(raw.split()) > 0:
                k = call_inside(raw.split())
                said, how = strip(" ".join(raw.split()[k:])), "transcript (inside)"
            else:
                continue
            if owner is not None:
                sim = self.owner_sim(clip, owner)
                floor = 0.30 if len(clip) >= 1.5 * SR else 0.20
                if sim < floor:
                    return None, f"not the owner's voice ({sim:.2f}) via {how}: {raw}"
            return said, how
        return None, f"no wake ({len(wakes)} spotter fires, {len(lines)} lines)"


def owner_windows(n, win=int(1.5 * SR), hop=int(0.5 * SR)):
    """OwnerWindows.kt: 1.5 s windows every 0.5 s, for lines of 2 s and more."""
    if n < int(2.0 * SR):
        return []
    return [(a, a + win) for a in range(0, n - win + 1, hop)]


def run(out, models, variants):
    clips = json.load(open(f"{out}/clips.json"))
    results = {}
    for variant in variants:
        flags = set(variant.replace("new", "t15,win").split(","))
        if variant == "base":
            flags = {"base"}
        pl = Pipeline(models, flags)
        owners = {}
        for c in clips:
            if c["kind"] == "enrol":
                a, _ = sf.read(f"{out}/{c['name']}.wav", dtype="float32")
                if "dn" in flags:
                    a = pl.stream(a)[0]
                owners.setdefault(c["owner"], []).append(pl.voiceprint(a))
        owners = {o: (lambda m: m / np.linalg.norm(m))(np.mean(v, axis=0)) for o, v in owners.items()}
        by = {}
        for c in clips:
            if c["kind"] == "enrol":
                continue
            a, _ = sf.read(f"{out}/{c['name']}.wav", dtype="float32")
            if c["kind"] == "noise":
                _, _, wakes = pl.stream(a)
                by.setdefault(f"noise:{c['cond']}", []).append(len(wakes))
                continue
            if c["kind"] == "neg":
                # A false wake is a line the app would take as an ask with no owner known.
                said, how = pl.ask(a, None)
                by.setdefault(f"neg:{c['cond']}", []).append(int(said is not None))
                continue
            said, how = pl.ask(a, owners[c["owner"]])
            ok = said is not None and c["key"] in norm(said).replace(" ", "")
            by.setdefault(c["cond"], []).append(int(ok))
            if not ok and os.environ.get("VERBOSE"):
                print(variant, c["name"], "->", said, "|", how)
            # Someone else saying the wake word: the same ask checked against another owner's
            # voice must be turned away (a false accept).
            if c["cond"] in IMPOSTOR_CONDS:
                ids = sorted(owners)
                other = ids[(ids.index(c["owner"]) + 1) % len(ids)]
                said, how = pl.ask(a, owners[other])
                by.setdefault(f"impostor:{c['cond']}", []).append(int(said is not None))
        print(variant, "untagged lines read:", pl.checks)
        results[variant] = {k: [sum(v), len(v)] for k, v in by.items()}
        print(variant, json.dumps(results[variant]))
    json.dump(results, open(f"{out}/results-{'+'.join(variants)}.json", "w"), indent=1)
    conds = sorted({k for r in results.values() for k in r}, key=lambda k: (k.split(":")[0] in ("neg", "noise", "impostor"), k))
    print("| condition | " + " | ".join(variants) + " |")
    print("|---|" + "---|" * len(variants))
    for k in conds:
        cells = []
        for v in variants:
            s, n = results[v].get(k, [0, 0])
            cells.append(f"{s} wakes" if k.startswith("noise:") else f"{s}/{n}")
        print(f"| {k} | " + " | ".join(cells) + " |")


if __name__ == "__main__":
    if sys.argv[1] == "gen":
        gen(sys.argv[2], sys.argv[3])
    else:
        run(sys.argv[2], sys.argv[3], sys.argv[4:])
