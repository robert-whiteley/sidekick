"""A spoken "Stop" over Sidekick's answer with other talk in the room: does the owner check tell them apart?

The phone test of 7 Dec (docs/retest/fix-listen2-stop.md, step 5) lost the owner's "Stop, please
stop." while background talk played: five voice checks scored 0.22 to 0.29, under the barge-in floor
of 0.30 (OwnerBarge.BARGE_IN_VOICE); with the talk alone and nobody saying stop the checks scored
0.21 to 0.24 (step 6). This bench rebuilds that on the laptop and scores the same clip the app checks
(CAM++ voiceprint of the interruption repeated to 1.5 s, OwnerAsk.clip), with the app's own scoring
(OwnerBarge.score: the plain cosine, or the cosine with Sidekick's own voice taken out).

  python stop_talk.py gen  OUT_DIR MODELS_DIR     # sherpa-onnx 1.12.x (TTS)
  python stop_talk.py run  OUT_DIR MODELS_DIR     # sherpa-onnx 2.0.2

What is mixed (all 16 kHz, speech at -26 dBFS RMS as in wake_noise.py):
  Sidekick's answer (Piper LibriTTS-R voice, 8 dB under the owner), through a light room;
  background talk: one other Kokoro voice ("talk") or five Piper voices ("babble");
  the interruption: an owner (6 Kokoro voices, enrolled from 3 clean asks as the app learns them)
  saying a stop phrase, or another person saying it (bystander), or nobody (talk alone: the
  background talk's own clip, the false-stop case).
Background levels are relative to the interruption: -10, -5, 0, +5 dB (+5 = the talk is louder).
An echo canceller is modelled by taking ERLE dB off the answer's part of the mix (0 = none).

Strategies scored on each clip (same clip, same model):
  plain   cosine of the clip's voiceprint and the owner's (what the app logs as "similarity")
  app     OwnerBarge.score: the larger of plain and the cosine with Sidekick's voice taken out
  trim    plain, on the speech frames of the clip only (Silero) instead of the whole clip
  bg      plain, after taking the background voice's direction out of both (needs a voiceprint of
          the talk alone: an idea, not in the app; upper bound for "remove what was said before")
Results: owner accepted at the app's floor (0.30), others accepted at it (false stops), and the
best accuracy over every floor for the owner against "bystander + talk alone".
"""
import json
import os
import sys

import numpy as np
import soundfile as sf

import wake_noise as wn

SR = wn.SR
OWNERS = wn.OWNERS
OTHERS = wn.OTHERS
STOPS = ["Stop.", "Stop, please stop.", "Stop, stop.", "Hey, stop!"]
ANSWER = ("The lighthouse stands on a rocky headland at the edge of the bay, and for more than a hundred "
          "years its keepers climbed the narrow stairs every evening to light the great lamp. Ships far out "
          "at sea steered by it, and the fishing families below the cliff set their clocks by its beam.")
TALK = ("Did you see the football results last night, they were absolutely unbelievable. I think we should "
        "get the train at half past nine and then walk from the station, the shop on the corner has closed "
        "again so I went to the supermarket instead.")
LEVELS = [-10, -5, 0, 5]
ERLES = [0, 10, 20]
FLOOR = 0.30  # OwnerBarge.BARGE_IN_VOICE
ONSET = int(3.0 * SR)  # where the interruption starts in a mix
CLIP_MS = {"Stop.": 600, "Stop, please stop.": 1504, "Stop, stop.": 1504, "Hey, stop!": 800}


def gen(out, models):
    import scipy.signal as ss
    import sherpa_onnx as so

    p = f"{models}/vits-piper-en_US-libritts_r-medium/"
    piper = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
        vits=so.OfflineTtsVitsModelConfig(model=p + "en_US-libritts_r-medium.onnx", tokens=p + "tokens.txt",
                                          data_dir=p + "espeak-ng-data"), num_threads=4)))
    k = f"{models}/kokoro-multi-lang-v1_0/"
    kokoro = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
        kokoro=so.OfflineTtsKokoroModelConfig(model=k + "model.onnx", voices=k + "voices.bin", tokens=k + "tokens.txt",
                                              data_dir=k + "espeak-ng-data", lexicon=k + "lexicon-us-en.txt"),
        num_threads=4)))

    def say(sid, text, tts=kokoro, speed=1.0):
        a = tts.generate(text, sid=sid, speed=speed)
        x = np.asarray(a.samples, dtype=np.float32)
        g = np.gcd(SR, a.sample_rate)
        x = ss.resample_poly(x, SR // g, a.sample_rate // g).astype(np.float32)
        env = np.convolve(np.abs(x), np.ones(160) / 160, mode="same")
        on = np.where(env > np.max(env) * 0.01)[0]
        x = x[on[0]:on[-1] + 1]
        return x / wn.rms(x) * 10 ** (-26 / 20)

    os.makedirs(out, exist_ok=True)
    rng = np.random.default_rng(23)
    put = lambda name, a: sf.write(f"{out}/{name}.wav", np.clip(a, -1, 1), SR, subtype="PCM_16")
    for o in OWNERS:
        for k_, t in enumerate(wn.ENROL):
            put(f"enrol_{o}_{k_}", say(o, t))
        for si, t in enumerate(STOPS):
            put(f"stop_{o}_{si}", say(o, t))
    for o in OTHERS:
        for si, t in enumerate(STOPS):
            put(f"stop_{o}_{si}", say(o, t))
    put("answer", say(310, ANSWER, piper, speed=0.95))
    put("talk", np.concatenate([say(14, TALK), say(6, "My sister is coming over on Sunday and she wants to bring the dog with her as well.")]))
    lines = [TALK[:90], TALK[90:], wn.TALK[0], wn.TALK[3], wn.TALK[1], wn.TALK[2]]
    babble = []
    for v in wn.BABBLE:
        babble.append(np.concatenate([np.concatenate([say(v, lines[rng.integers(len(lines))], piper),
                                                      np.zeros(int(rng.uniform(0.1, 0.4) * SR), np.float32)])
                                      for _ in range(6)]))
    n = min(len(b) for b in babble)
    put("babble", sum(b[:n] / wn.rms(b[:n]) for b in babble) * 10 ** (-26 / 20) / 2)
    print("done", len(os.listdir(out)), "files")


def at_level(x, ref, db):
    return x / wn.rms(x) * wn.rms(ref) * 10 ** (db / 20)


def fit(x, n, start=0):
    x = x[start:start + n]
    return np.concatenate([x, np.zeros(n - len(x), np.float32)]) if len(x) < n else x


def run(out, models):
    pl = wn.Pipeline(models, {"new"})
    rd = lambda n: sf.read(f"{out}/{n}.wav", dtype="float32")[0]
    answer, talk, babble = rd("answer"), rd("talk"), rd("babble")
    rng = np.random.default_rng(5)
    room = wn.room(rng)
    answer = np.convolve(answer, room).astype(np.float32)
    total = ONSET + int(3.0 * SR)
    owners = {}
    for o in OWNERS:
        owners[o] = np.mean([pl.voiceprint(rd(f"enrol_{o}_{k}")) for k in range(3)], axis=0)
        owners[o] /= np.linalg.norm(owners[o])

    def vad_trim(x):
        v = pl.so.VoiceActivityDetector(pl.vadcfg, buffer_size_in_seconds=30)
        for i in range(0, len(x) - wn.WINDOW + 1, wn.WINDOW):
            v.accept_waveform(x[i:i + wn.WINDOW])
        v.flush()
        parts = []
        while not v.empty():
            parts.append(np.asarray(v.front.samples, np.float32))
            v.pop()
        return np.concatenate(parts) if parts else x

    def clip_of(x, n):
        """OwnerAsk.clip: repeated to 1.5 s so the model gets a voiceprint."""
        need = int(1.5 * SR)
        if len(x) >= need:
            return x
        return np.tile(x, int(np.ceil(need / max(len(x), 1))))[:need]

    def vp(x):
        return pl.voiceprint(clip_of(x, 0))

    def without(v, d):
        d = d / (np.linalg.norm(d) + 1e-9)
        w = v - np.dot(v, d) * d
        return w / (np.linalg.norm(w) + 1e-9)

    rows = []
    for bgname, bg in (("talk", talk), ("babble", babble)):
        for lvl in LEVELS:
            for erle in ERLES:
                for kind in ("owner", "bystander", "none"):
                    for oi, o in enumerate(OWNERS):
                        for si, phrase in enumerate(STOPS):
                            if kind == "none" and si != 0:
                                continue
                            ans = fit(answer, total, int(rng.integers(0, 4 * SR))) * 10 ** (-8 / 20) / 10 ** (erle / 20)
                            if kind == "none":
                                stop = np.zeros(int(0.6 * SR), np.float32)
                                ref = rd(f"stop_{o}_{si}")  # level reference only
                            else:
                                who = o if kind == "owner" else OTHERS[(oi + si) % len(OTHERS)]
                                stop = np.convolve(rd(f"stop_{who}_{si}"), room).astype(np.float32)
                                ref = stop
                            n = int(CLIP_MS[phrase] * SR / 1000) if kind != "none" else int(1.0 * SR)
                            bgx = at_level(fit(bg, total, int(rng.integers(0, max(1, len(bg) - total)))), ref, lvl)
                            mix = ans * 0 + ans + bgx
                            if kind != "none":
                                mix[ONSET:ONSET + len(stop)] += stop
                            clip = mix[ONSET:ONSET + n]
                            # Sidekick's voice alone (what the app takes from just before the clip).
                            echo = vp(ans[ONSET - int(1.6 * SR):ONSET])
                            owner = owners[o]
                            v = vp(clip)
                            plain = float(np.dot(v, owner))
                            r = float(np.dot(without(v, echo), without(owner, echo)))
                            app = max(plain, r)
                            vt = vp(vad_trim(clip))
                            trim = float(np.dot(vt, owner))
                            bgv = vp(bgx[ONSET - int(1.6 * SR):ONSET])
                            bgs = float(np.dot(without(v, bgv), without(owner, bgv)))
                            rows.append({"bg": bgname, "lvl": lvl, "erle": erle, "kind": kind, "phrase": phrase,
                                         "plain": plain, "app": app, "trim": trim, "bg_removed": bgs})
        print(bgname, "done", len(rows), flush=True)
    json.dump(rows, open(f"{out}/stop-results.json", "w"))
    report(rows)


def auc(pos, neg):
    pos, neg = np.asarray(pos), np.asarray(neg)
    return float(np.mean([(p > n) + 0.5 * (p == n) for p in pos for n in neg]))


def report(rows):
    strategies = ["plain", "app", "trim", "bg_removed"]
    print("owner accepted at 0.30 / others (bystander, talk alone) accepted at 0.30 / AUC owner vs others")
    for bg in ("talk", "babble"):
        for erle in ERLES:
            for lvl in LEVELS:
                sel = [r for r in rows if r["bg"] == bg and r["erle"] == erle and r["lvl"] == lvl]
                line = f"{bg:6} ERLE {erle:2} bg {lvl:+3} dB |"
                for s in strategies:
                    own = [r[s] for r in sel if r["kind"] == "owner"]
                    oth = [r[s] for r in sel if r["kind"] != "owner"]
                    line += f" {s}: {np.mean(np.array(own) >= FLOOR):.2f}/{np.mean(np.array(oth) >= FLOOR):.2f}/{auc(own, oth):.2f} |"
                print(line)
    print("by phrase length, ERLE 10, all backgrounds (plain / app)")
    for ph in STOPS:
        sel = [r for r in rows if r["erle"] == 10 and r["phrase"] == ph]
        own = [r for r in sel if r["kind"] == "owner"]
        print(f"{ph!r:22} owner mean plain {np.mean([r['plain'] for r in own]):.2f} app {np.mean([r['app'] for r in own]):.2f}")


if __name__ == "__main__":
    if sys.argv[1] == "gen":
        gen(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == "report":
        report(json.load(open(f"{sys.argv[2]}/stop-results.json")))
    else:
        run(sys.argv[2], sys.argv[3])
