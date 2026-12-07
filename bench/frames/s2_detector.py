"""Spike S2 (live-video plan 4.4): does an object detector plus a tracker count COCO things in the
counting video (SK-COUNT-01) better than the app's sightings route?

  python3 -I bench/frames/s2_detector.py MODELS_DIR [FPS ...]

MODELS_DIR holds the ONNX files (all Apache-2.0):
  yolox_nano.onnx   github.com/Megvii-BaseDetection/YOLOX releases 0.1.1rc0 (0.9 M parameters)
  yolox_tiny.onnx   the same release (5 M parameters)
  rtdetr_r18.onnx   huggingface.co/onnx-community/rtdetr_r18vd onnx/model.onnx (20 M parameters)
The frames are drawn by scripts/video-fixtures (Pillow), sampled the way the live camera samples
(FPS, default 1 and 2), scaled to the 640 px keyframe the app stores. The tracker is the plain
IoU tracker the plan names (greedy matching per class, a track survives two missed frames), and a
track counts once it was seen twice. The counts asked in the video_count group that a COCO
detector can know (cars, birds, sheep) are scored as emu-score.py scores them: cars exactly,
birds and sheep within 2. Prints one JSON line per model and rate, with ms per frame on this CPU.
"""
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / 'scripts' / 'video-fixtures'))
from skvid import count as scene  # noqa: E402
from skvid import lib  # noqa: E402

TRUTH = lib.load_truth('SK-COUNT-01')
# COCO class ids (80 contiguous) -> the truth's count name and the score's tolerance.
CLASSES = {2: ('cars', 0), 14: ('birds', 2), 18: ('sheep', 2)}
KEYFRAME_EDGE = 640
SCORE_MIN = 0.35


def frames(fps):
    n = int(TRUTH['duration'] * fps)
    for i in range(n):
        t = i / fps
        img = lib.frame_at(scene.draw, t).convert('RGB')
        k = KEYFRAME_EDGE / max(img.size)
        yield t, img.resize((round(img.width * k), round(img.height * k)))


def letterbox(img, size):
    k = min(size / img.width, size / img.height)
    w, h = round(img.width * k), round(img.height * k)
    canvas = np.full((size, size, 3), 114, dtype=np.uint8)
    canvas[:h, :w] = np.asarray(img.resize((w, h)))
    return canvas, k


class Yolox:
    def __init__(self, path):
        self.s = ort.InferenceSession(path)
        self.size = self.s.get_inputs()[0].shape[2]
        grids, strides = [], []
        for st in (8, 16, 32):
            g = self.size // st
            yv, xv = np.meshgrid(np.arange(g), np.arange(g), indexing='ij')
            grids.append(np.stack((xv, yv), 2).reshape(-1, 2))
            strides.append(np.full((g * g, 1), st))
        self.grid = np.concatenate(grids)
        self.stride = np.concatenate(strides)

    def __call__(self, img):
        x, k = letterbox(img, self.size)
        # The release ONNX files take BGR 0..255, no normalising.
        x = x[:, :, ::-1].transpose(2, 0, 1)[None].astype(np.float32)
        out = self.s.run(None, {self.s.get_inputs()[0].name: x})[0][0]
        xy = (out[:, :2] + self.grid) * self.stride
        wh = np.exp(out[:, 2:4]) * self.stride
        scores = out[:, 4:5] * out[:, 5:]
        boxes = np.concatenate((xy - wh / 2, xy + wh / 2), 1) / k
        return boxes, scores


class RtDetr:
    def __init__(self, path):
        self.s = ort.InferenceSession(path)

    def __call__(self, img):
        x = np.asarray(img.resize((640, 640)), dtype=np.float32) / 255
        logits, boxes = self.s.run(None, {'pixel_values': x.transpose(2, 0, 1)[None]})
        scores = 1 / (1 + np.exp(-logits[0]))
        cx, cy, w, h = (boxes[0] * [img.width, img.height, img.width, img.height]).T
        return np.stack((cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), 1), scores


def nms(boxes, scores, iou=0.5):
    order = np.argsort(-scores)
    keep = []
    while order.size:
        i = order[0]
        keep.append(i)
        rest = order[1:]
        order = rest[iou_of(boxes[i], boxes[rest]) < iou]
    return keep


def iou_of(a, b):
    x1 = np.maximum(a[0], b[:, 0])
    y1 = np.maximum(a[1], b[:, 1])
    x2 = np.minimum(a[2], b[:, 2])
    y2 = np.minimum(a[3], b[:, 3])
    inter = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
    area = lambda r: (r[..., 2] - r[..., 0]) * (r[..., 3] - r[..., 1])  # noqa: E731
    return inter / np.maximum(area(a) + area(b) - inter, 1e-6)


def detections(model, img):
    boxes, scores = model(img)
    out = {}
    for c in CLASSES:
        m = scores[:, c] >= SCORE_MIN
        b, s = boxes[m], scores[m, c]
        out[c] = b[nms(b, s)] if len(b) else np.zeros((0, 4))
    return out


class Tracker:
    """Greedy IoU matching per class; a track ends after [max_miss] frames unseen."""

    def __init__(self, min_iou=0.2, max_miss=2, min_hits=2):
        self.min_iou, self.max_miss, self.min_hits = min_iou, max_miss, min_hits
        self.live = {c: [] for c in CLASSES}
        self.done = {c: [] for c in CLASSES}

    def step(self, dets):
        for c, boxes in dets.items():
            tracks = self.live[c]
            free = list(range(len(boxes)))
            for tr in sorted(tracks, key=lambda t: -t['hits']):
                if not free:
                    break
                ious = iou_of(tr['box'], boxes[free])
                j = int(np.argmax(ious))
                if ious[j] >= self.min_iou:
                    tr.update(box=boxes[free[j]], hits=tr['hits'] + 1, miss=0)
                    free.pop(j)
                    tr['seen'] = True
            for tr in tracks:
                if not tr.pop('seen', False):
                    tr['miss'] += 1
            self.done[c] += [t for t in tracks if t['miss'] > self.max_miss]
            tracks[:] = [t for t in tracks if t['miss'] <= self.max_miss]
            tracks += [dict(box=boxes[j], hits=1, miss=0) for j in free]

    def counts(self):
        return {CLASSES[c][0]: sum(t['hits'] >= self.min_hits for t in self.done[c] + self.live[c]) for c in CLASSES}


def run(name, model, fps):
    tracker = Tracker()
    ms = []
    peak = {CLASSES[c][0]: 0 for c in CLASSES}
    for _, img in frames(fps):
        t0 = time.perf_counter()
        dets = detections(model, img)
        ms.append((time.perf_counter() - t0) * 1000)
        tracker.step(dets)
        for c, b in dets.items():
            peak[CLASSES[c][0]] = max(peak[CLASSES[c][0]], len(b))
    counts = tracker.counts()
    right = {k: abs(counts[k] - TRUTH['counts'][k]) <= tol for k, tol in CLASSES.values()}
    return dict(
        model=name, fps=fps, frames=len(ms), counts=counts, peak_in_one_frame=peak,
        truth={k: TRUTH['counts'][k] for k, _ in CLASSES.values()}, right=right,
        score=f'{sum(right.values())}/{len(right)}',
        ms_p50=round(float(np.median(ms)), 1), ms_p95=round(float(np.percentile(ms, 95)), 1),
    )


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    models_dir = Path(argv[1])
    rates = [float(x) for x in argv[2:]] or [1.0, 2.0]
    makers = {'yolox_nano': Yolox, 'yolox_tiny': Yolox, 'rtdetr_r18': RtDetr}
    for name, make in makers.items():
        path = models_dir / f'{name}.onnx'
        if not path.exists():
            continue
        model = make(str(path))
        for fps in rates:
            print(json.dumps(run(name, model, fps)), flush=True)


if __name__ == '__main__':
    os.environ.setdefault('OMP_NUM_THREADS', '4')
    main(sys.argv)
