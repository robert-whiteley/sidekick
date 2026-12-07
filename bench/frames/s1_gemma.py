"""S1 baseline: EmbeddingGemma 2 (text + vision, 440M, the memory-search model the app ships) on the
same frames and questions as s1_local.py. Runs the app's own .litertlm file with the LiteRT-LM
Python package (pip install litert-lm), 256 numbers, photos shrunk to 512 px first, as Embedder.kt does.
Run: FRAMES=<frames dir> python s1_gemma.py embeddinggemma-2-text-vision-440m.litertlm [max frames]"""
import sys, os, json, time, tempfile, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import s1_eval as E
from PIL import Image
import litert_lm as L
from litert_lm._messages import ImageFile
model = sys.argv[1]; limit = int(sys.argv[2]) if len(sys.argv) > 2 else 0
eng = L.EmbeddingEngine(model, backend=L.Backend.CPU(thread_count=int(os.environ.get('THREADS', '4'))), vision_backend=L.Backend.CPU(thread_count=int(os.environ.get('THREADS', '4'))))
opts = L.EmbeddingOptions(normalize=True, output_size=256)
fr = E.frames()
if limit: fr = fr[::max(1, len(fr)//limit)]
tmp = tempfile.mkdtemp(); embs = []; times = []
cache = os.environ.get('CACHE', '')
if cache and os.path.exists(cache): cached = dict(np.load(cache, allow_pickle=True)['d'].item())
else: cached = {}
for v, s, f in fr:
    key = f'{v}/{s}'
    if key in cached: embs.append(cached[key]); continue
    im = Image.open(f).convert('RGB'); im.thumbnail((512, 512)); p = os.path.join(tmp, 'a.jpg'); im.save(p, quality=90)
    t0 = time.perf_counter()
    r = eng.compute_embedding([ImageFile(p)], opts)
    times.append(time.perf_counter() - t0); cached[key] = np.array(r.embedding, dtype=np.float32); embs.append(cached[key])
    if cache and len(cached) % 20 == 0: np.savez(cache, d=cached)
    print(len(embs), round(times[-1], 2), flush=True)
if cache: np.savez(cache, d=cached)
Em = E.norm(np.stack(embs)); qs = E.queries(); Q = []; tt = []
for q in qs:
    t0 = time.perf_counter(); r = eng.compute_embedding([q[3]], opts); tt.append(time.perf_counter() - t0)
    Q.append(np.array(r.embedding, dtype=np.float32))
S = E.norm(np.stack(Q)) @ Em.T; keyv = [(v, s) for v, s, _ in fr]; r1 = r5 = 0; per = {}
for qi, (v, eid, k, t, a, b) in enumerate(qs):
    order = np.argsort(-S[qi]); h = lambda n: any(keyv[j][0] == v and a <= keyv[j][1] <= b for j in order[:n])
    h1, h5 = h(1), h(5); r1 += h1; r5 += h5; d = per.setdefault(k, [0, 0, 0]); d[0] += 1; d[1] += h1; d[2] += h5
n = len(qs)
print(json.dumps(dict(name='embeddinggemma-2', queries=n, frames=len(fr), recall1=round(r1/n, 3), recall5=round(r5/n, 3),
  ms_image_p50=round(1000*float(np.median(times)), 1) if times else None, ms_text_p50=round(1000*float(np.median(tt)), 1),
  per_kind={k: [round(v[1]/v[0], 2), round(v[2]/v[0], 2)] for k, v in per.items()})))
