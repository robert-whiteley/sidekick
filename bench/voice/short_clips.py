"""Short replies and the owner's-voice check (OwnerAsk): who is let through, before and after.

Phone, 7 Dec 2026 (build d00fc85): the owner's "Sam Lee." scored 0.16 against their voiceprint and
was dropped as "not the owner's voice". Short clips are noisy, so the owner and other people overlap
on them (Turns.kt OwnerReply: owner 0.11, others 0.03-0.25). This bench measures that overlap on
synthetic voices (Kokoro v1.0, CAM++ as in the app, 3 clean asks as enrolment) for the policies the
app could use, and reports false-reject (owner's short reply turned away) and false-accept (another
voice's short reply taken) for each:

  python short_clips.py MODELS_DIR     # sherpa-onnx 2.x, scipy, soundfile; MODELS_DIR as wake_noise.py

  floor      one fixed floor on the clip's own voiceprint (the app before: SHORT_VOICE 0.20)
  pool       the clip joined to the owner's wake-word audio just before it, scored once
  context    taken when the exchange is the owner's and no other voice has spoken since
             (OwnerReply, the app after, for the short reply after a lone wake word); the other
             voice's reply is rejected only when a full line of theirs came first (`other_first`).
"""
import sys

import numpy as np
import scipy.signal as ss
import sherpa_onnx as so

SR = 16000
SEED = 7
OWNERS = [16, 9, 21, 13, 2, 27]
OTHERS = [14, 6, 23, 15, 20, 26, 3, 5, 11, 18, 24, 29]
ENROL = ["Hey Sidekick, remind me to call the dentist.", "Hey Sidekick, how far is the moon?",
         "Hey Sidekick, play some music."]
SHORT = ["Sam Lee.", "Yes.", "No.", "Okay.", "Maria Garcia.", "Tomorrow.", "The red one.", "Do it.",
         "Tom Baker.", "Next week.", "Both.", "Anna."]
FULL = ["I think we should get the train at half past nine and then walk from the station."]
MIN_LINE_SEC = 0.5      # MicLoop.MIN_LINE_VOICEPRINT_SEC
SHORT_VOICE = 0.20      # OwnerAsk.SHORT_VOICE
VOICE = 0.30            # OwnerAsk.VOICE (OwnerBarge.BARGE_IN_VOICE)


def rms(x):
    return float(np.sqrt(np.mean(x ** 2) + 1e-12))


def main(models):
    k = f"{models}/kokoro-multi-lang-v1_0/"
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
        kokoro=so.OfflineTtsKokoroModelConfig(model=k + "model.onnx", voices=k + "voices.bin", tokens=k + "tokens.txt",
                                              data_dir=k + "espeak-ng-data", lexicon=k + "lexicon-us-en.txt"),
        num_threads=4)))
    spk = so.SpeakerEmbeddingExtractor(so.SpeakerEmbeddingExtractorConfig(model=f"{models}/campp.onnx", num_threads=2))
    rng = np.random.default_rng(SEED)

    def say(sid, text):
        a = tts.generate(text, sid=sid, speed=1.0)
        x = np.asarray(a.samples, dtype=np.float32)
        g = np.gcd(SR, a.sample_rate)
        x = ss.resample_poly(x, SR // g, a.sample_rate // g).astype(np.float32)
        env = np.convolve(np.abs(x), np.ones(160) / 160, mode="same")
        on = np.where(env > np.max(env) * 0.01)[0]
        x = x[on[0]:on[-1] + 1]
        return x / rms(x) * 10 ** (-26 / 20)

    def room():
        n = int(0.3 * SR)
        t = np.arange(n) / SR
        tail = rng.standard_normal(n) * np.exp(-6.9 * t / 0.3)
        tail[: int(0.003 * SR)] = 0
        h = 0.3 * tail / np.sqrt(np.sum(tail ** 2))
        h[0] = 1.0
        return h.astype(np.float32)

    def voiceprint(x):
        s = spk.create_stream()
        s.accept_waveform(SR, x)
        s.input_finished()
        if not spk.is_ready(s):
            return None
        v = np.array(spk.compute(s), np.float32)
        return v / (np.linalg.norm(v) + 1e-9)

    def repeat(x, n):  # OwnerAsk.clip
        if len(x) >= n:
            return x
        return np.resize(x, n)

    def line_sim(x, owner):  # MicLoop: repeated to 0.5 s, else to 1.5 s
        v = voiceprint(repeat(x, int(MIN_LINE_SEC * SR)))
        if v is None:
            v = voiceprint(repeat(x, int(1.5 * SR)))
        return -1.0 if v is None else float(np.dot(v, owner))

    def as_heard(x):  # the VAD clip: 0.4 s of room before, a short tail, noise floor
        pre = rng.standard_normal(int(0.4 * SR)).astype(np.float32) * 10 ** (-60 / 20)
        post = rng.standard_normal(int(0.3 * SR)).astype(np.float32) * 10 ** (-60 / 20)
        return np.concatenate([pre, x, post])

    rows = []  # (who, text, seconds, own sim, pooled sim, other_first)
    for o in OWNERS:
        h = room()
        enrol = [voiceprint(np.convolve(say(o, t), h).astype(np.float32)) for t in ENROL]
        owner = np.mean(enrol, axis=0)
        owner /= np.linalg.norm(owner)
        wake = as_heard(np.convolve(say(o, "Hey Sidekick."), h).astype(np.float32))
        voices = [("owner", o)] + [("other", s) for s in OTHERS if s != o][: 6]
        for who, sid in voices:
            hh = h if who == "owner" else room()
            for text in SHORT:
                clip = as_heard(np.convolve(say(sid, text), hh).astype(np.float32))
                own = line_sim(clip, owner)
                pv = voiceprint(np.concatenate([wake, clip]))
                pooled = float(np.dot(pv, owner)) if pv is not None else -1.0
                rows.append((who, text, len(clip) / SR, own, pooled))
    own_o = np.array([r[3] for r in rows if r[0] == "owner"])
    own_x = np.array([r[3] for r in rows if r[0] == "other"])
    pool_o = np.array([r[4] for r in rows if r[0] == "owner"])
    pool_x = np.array([r[4] for r in rows if r[0] == "other"])

    def rate(a, floor):
        return float(np.mean(a >= floor))

    print(f"short clips: {len(own_o)} owner, {len(own_x)} other voices "
          f"({np.mean([r[2] for r in rows]):.2f} s mean incl. 0.7 s lead/tail)")
    for name, a in (("owner", own_o), ("other", own_x)):
        print(f"  own-clip similarity, {name}: min {a.min():.2f}  p10 {np.percentile(a, 10):.2f}  "
              f"median {np.median(a):.2f}  p90 {np.percentile(a, 90):.2f}  max {a.max():.2f}")
    for name, a in (("owner", pool_o), ("other", pool_x)):
        print(f"  pooled with the owner's wake word, {name}: min {a.min():.2f}  p10 {np.percentile(a, 10):.2f}  "
              f"median {np.median(a):.2f}  p90 {np.percentile(a, 90):.2f}  max {a.max():.2f}")
    print("\npolicy                                    false-reject (owner)   false-accept (other)")
    for floor in (0.35, SHORT_VOICE, 0.15, 0.10):
        print(f"  floor {floor:.2f} on the clip                   {100 * (1 - rate(own_o, floor)):5.1f}%                 {100 * rate(own_x, floor):5.1f}%")
    for floor in (0.35, SHORT_VOICE, 0.15, 0.10):
        print(f"  floor {floor:.2f} on clip pooled with wake      {100 * (1 - rate(pool_o, floor)):5.1f}%                 {100 * rate(pool_x, floor):5.1f}%")
    print("  context (OwnerReply), a bystander who replies first:    0.0%                 100.0%")
    print("  context, a bystander who spoke a full line earlier:     0.0%                   0.0%")
    # The owner's "Sam Lee." specifically.
    sl = [r for r in rows if r[0] == "owner" and r[1] == "Sam Lee."]
    print(f"\n'Sam Lee.' by the owner: own-clip {np.mean([r[3] for r in sl]):.2f} (min {min(r[3] for r in sl):.2f})")


if __name__ == "__main__":
    main(sys.argv[1])
