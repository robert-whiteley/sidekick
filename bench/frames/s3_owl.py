"""Spike S3: open-vocabulary counting. OWL-ViT B/32 (Apache-2.0, int8 ONNX, 155 MB) finds boxes for a
class named in the question, a tracker (box overlap, distance and picture-embedding likeness)
makes the same thing in several frames count once.

  python3 -I bench/frames/s3_owl.py OWL_DIR [FPS] [SCORE ...]

OWL_DIR holds onnx/model_quantized.onnx and tokenizer.json (huggingface.co/Xenova/owlvit-base-patch32).
Frames: SK-COUNT-01 as bench/frames/s2_detector.py draws them. Prints one JSON line per score bar.
"""
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / 'scripts' / 'video-fixtures'))
from skvid import count as scene  # noqa: E402
from skvid import lib  # noqa: E402

TRUTH = lib.load_truth('SK-COUNT-01')
# What the question names -> (truth key, tolerance as emu-score.py scores it, the time window it was in).
ASKS = {
    'car': ('cars', 0), 'bird': ('birds', 2), 'sheep': ('sheep', 2),
    'lamp post': ('lampposts', 0), 'traffic cone': ('cones', 0),
}
MEAN = np.array([0.48145466, 0.4578275, 0.40821073], np.float32)
STD = np.array([0.26862954, 0.26130258, 0.27577711], np.float32)
SIZE = 768


def frames(fps):
    for i in range(int(TRUTH['duration'] * fps)):
        t = i / fps
        yield t, lib.frame_at(scene.draw, t).convert('RGB')


def prep(img):
    k = SIZE / max(img.size)
    w, h = round(img.width * k), round(img.height * k)
    canvas = np.full((SIZE, SIZE, 3), 0.5, np.float32)  # padded bottom, as OWL-ViT pads
    canvas[:h, :w] = np.asarray(img.resize((w, h)), np.float32) / 255
    return ((canvas - MEAN) / STD).transpose(2, 0, 1)[None], img.width / (w / SIZE * SIZE) if False else k


class Owl:
    def __init__(self, d):
        self.s = ort.InferenceSession(str(Path(d) / 'onnx/model_quantized.onnx'))
        self.tok = Tokenizer.from_file(str(Path(d) / 'tokenizer.json'))
        self.tok.enable_padding(length=16)
        self.tok.enable_truncation(16)

    def text(self, names):
        e = self.tok.encode_batch([f'a photo of a {n}' for n in names])
        return np.array([x.ids for x in e], np.int64), np.array([x.attention_mask for x in e], np.int64)

    def __call__(self, img, ids, mask):
        x, k = prep(img)
        out = self.s.run(None, {'input_ids': ids, 'attention_mask': mask, 'pixel_values': x})
        logits, boxes, emb = out[0][0], out[1][0], out[3][0].reshape(576, 768)
        scores = 1 / (1 + np.exp(-logits))
        cx, cy, w, h = boxes.T
        # boxes are fractions of the padded square; back to the picture's pixels.
        s = SIZE / k
        b = np.stack(((cx - w / 2) * s, (cy - h / 2) * s, (cx + w / 2) * s, (cy + h / 2) * s), 1)
        return b, scores, emb


def iou(a, b):
    x1 = np.maximum(a[0], b[:, 0]); y1 = np.maximum(a[1], b[:, 1])
    x2 = np.minimum(a[2], b[:, 2]); y2 = np.minimum(a[3], b[:, 3])
    inter = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
    ar = lambda r: (r[..., 2] - r[..., 0]) * (r[..., 3] - r[..., 1])  # noqa: E731
    return inter / np.maximum(ar(a) + ar(b) - inter, 1e-6)


def nms(b, s, t=0.3):
    o = np.argsort(-s); keep = []
    while o.size:
        i = o[0]; keep.append(i); o = o[1:][iou(b[i], b[o[1:]]) < t]
    return keep


def cos(a, b):
    return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))


class Tracker:
    """Same thing across frames: box overlap or a near centre (it moved), and a likeness of the
    picture embedding at the box's centre; a track lives [max_miss] frames unseen and counts once
    seen [min_hits] times."""
    def __init__(self, max_miss=2, min_hits=2, near=0.35, like=0.6):
        self.max_miss, self.min_hits, self.near, self.like = max_miss, min_hits, near, like
        self.live, self.done = [], []

    def step(self, boxes, embs, width):
        free = list(range(len(boxes)))
        for tr in sorted(self.live, key=lambda t: -t['hits']):
            best, bj = -1, None
            for j in free:
                c0 = (tr['box'][:2] + tr['box'][2:]) / 2; c1 = (boxes[j][:2] + boxes[j][2:]) / 2
                near = np.linalg.norm(c0 - c1) / width < self.near
                ov = iou(tr['box'], boxes[j][None])[0] > 0.1
                like = cos(tr['emb'], embs[j])
                sc = like + (0.2 if ov else 0)
                if (near or ov) and like >= self.like and sc > best:
                    best, bj = sc, j
            if bj is not None:
                tr.update(box=boxes[bj], emb=embs[bj], hits=tr['hits'] + 1, miss=0, seen=True)
                free.remove(bj)
        for tr in self.live:
            if not tr.pop('seen', False):
                tr['miss'] += 1
        self.done += [t for t in self.live if t['miss'] > self.max_miss]
        self.live = [t for t in self.live if t['miss'] <= self.max_miss]
        self.live += [dict(box=boxes[j], emb=embs[j], hits=1, miss=0) for j in free]

    def count(self):
        return sum(t['hits'] >= self.min_hits for t in self.done + self.live)


def patch_of(box, width, height):
    k = SIZE / max(width, height)
    cx = (box[0] + box[2]) / 2 * k; cy = (box[1] + box[3]) / 2 * k
    return min(23, int(cy / SIZE * 24)) * 24 + min(23, int(cx / SIZE * 24))


def main(argv):
    d = argv[1]; fps = float(argv[2]) if len(argv) > 2 else 1.0
    bars = [float(x) for x in argv[3:]] or [0.1, 0.15, 0.2, 0.3]
    owl = Owl(d); names = list(ASKS); ids, mask = owl.text(names)
    cache, ms = [], []
    for _, img in frames(fps):
        t0 = time.perf_counter(); r = owl(img, ids, mask); ms.append((time.perf_counter() - t0) * 1000)
        cache.append((r, img.size))
    for bar in bars:
        trackers = {n: Tracker() for n in names}; peak = {n: 0 for n in names}
        for (b, sc, emb), (w, h) in cache:
            for qi, n in enumerate(names):
                m = sc[:, qi] >= bar
                if not m.any():
                    trackers[n].step(np.zeros((0, 4)), [], w); continue
                bb, ss, ee = b[m], sc[m, qi], emb[m]
                keep = nms(bb, ss)
                trackers[n].step(bb[keep], ee[keep], w)
                peak[n] = max(peak[n], len(keep))
        counts = {ASKS[n][0]: trackers[n].count() for n in names}
        right = {ASKS[n][0]: abs(counts[ASKS[n][0]] - TRUTH['counts'][ASKS[n][0]]) <= ASKS[n][1] for n in names}
        print(json.dumps(dict(model='owlvit-b32-int8', fps=fps, bar=bar, counts=counts, peak=peak,
              truth={v[0]: TRUTH['counts'][v[0]] for v in ASKS.values()}, right=right,
              score=f'{sum(right.values())}/{len(right)}', ms_p50_5_classes=round(float(np.median(ms)), 0))), flush=True)


if __name__ == '__main__':
    os.environ.setdefault('OMP_NUM_THREADS', '4')
    main(sys.argv)
