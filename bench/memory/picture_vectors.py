"""Picture vectors for the corpus (every 2nd second of each SK video, as hybrid_eval.py reads them):
TinyCLIP (the fast model the camera makes at capture) and EmbeddingGemma's image vector (the big one),
each with its time per frame. Writes vectors.npz.

    python picture_vectors.py FRAMES_DIR TINYCLIP_VISION.onnx EMBEDDER.litertlm OUT.npz [--step 2] [--threads 1]
"""
import glob, os, sys, time
import numpy as np, onnxruntime as ort
from PIL import Image
import litert_lm
from litert_lm import Content, EmbeddingEngine, EmbeddingOptions
frames, vis, emb, out = sys.argv[1:5]
step = int(sys.argv[sys.argv.index('--step') + 1]) if '--step' in sys.argv else 2
th = int(sys.argv[sys.argv.index('--threads') + 1]) if '--threads' in sys.argv else 1
litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
so = ort.SessionOptions(); so.intra_op_num_threads = th
vs = ort.InferenceSession(vis, so)
mean = np.array((0.48145466, 0.4578275, 0.40821073), np.float32); std = np.array((0.26862954, 0.26130258, 0.27577711), np.float32)
e = EmbeddingEngine(emb, backend=litert_lm.interfaces.CPU(thread_count=th), vision_backend=litert_lm.interfaces.CPU(thread_count=th))
o = EmbeddingOptions(normalize=True, output_size=256)
keys, tc, eg, t_tc, t_eg = [], [], [], [], []
for vdir in sorted(glob.glob(f'{frames}/SK-*')):
    for i, f in enumerate(sorted(glob.glob(f'{vdir}/*.jpg'))):
        if i % step: continue
        t0 = time.perf_counter()
        im = Image.open(f).convert('RGB').resize((224, 224), Image.BICUBIC)
        x = ((np.asarray(im, np.float32) / 255 - mean) / std).transpose(2, 0, 1)[None]
        tc.append(vs.run(None, {'pixel_values': x})[0][0]); t_tc.append(time.perf_counter() - t0)
        t0 = time.perf_counter()
        eg.append(np.array(e.compute_embedding(Content.ImageFile(f), o).embedding, np.float32)); t_eg.append(time.perf_counter() - t0)
        keys.append((os.path.basename(vdir), i))
np.savez(out, videos=np.array([k[0] for k in keys]), t=np.array([k[1] for k in keys]), tinyclip=np.stack(tc), egemma=np.stack(eg),
         ms_tinyclip=np.array(t_tc) * 1000, ms_egemma=np.array(t_eg) * 1000)
print('frames', len(keys), 'tinyclip ms p50', np.median(t_tc) * 1000, 'egemma ms p50', np.median(t_eg) * 1000)
