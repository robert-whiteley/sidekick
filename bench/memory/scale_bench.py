"""Search latency at 1k, 10k and 100k remembered frames, synthetic vectors, on sqlite-vec 0.1.9 (the app ships 0.1.7-alpha.2 in
op-sqlite's Android build, which links bionic and cannot be loaded on a laptop; the SQL used here is in both), same SQL shapes as src/memory/vector-index.ts.

    python scale_bench.py [sizes...]      (needs `pip install sqlite-vec numpy`)

Vectors are clustered (a scene's frames are alike: N/20 centres plus noise), unit length. Queries are
stored items with noise added, so a true neighbour exists. Reports per size: p50 / p95 ms for
  flat      vec0 float[256] cosine, k=50 (what recall does today: brute force)
  flat8     vec0 int8[512] cosine, k=50 (the fast frame model's table)
  two-stage vec0 bit[256] hamming k=400 then exact cosine on those rows (binary prefilter, rescored)
  window    exact cosine over the rows of one day / one hour found by the time index
and recall@10 against exact search, the insert time and the file size.
"""
import os, sqlite3, sys, time
import numpy as np
import sqlite_vec
sizes = [int(x) for x in sys.argv[1:]] or [1000, 10000, 100000]
rng = np.random.default_rng(7)
def unit(a): return (a / np.linalg.norm(a, axis=1, keepdims=True)).astype(np.float32)
def data(n, d):
    k = max(5, n // 20); centres = unit(rng.normal(size=(k, d)))
    x = centres[rng.integers(0, k, n)] + 0.35 * rng.normal(size=(n, d)) / np.sqrt(d)
    return unit(x)
def bits(x): return np.packbits(x > 0).tobytes()
def q8(x): return np.clip(np.round(x * 127), -127, 127).astype(np.int8)
def pct(a, p): return float(np.percentile(a, p))
DAY = 86_400_000
for n in sizes:
    path = f'/tmp/scale_{n}.db'
    if os.path.exists(path): os.remove(path)
    db = sqlite3.connect(path); db.enable_load_extension(True); sqlite_vec.load(db); db.enable_load_extension(False)
    d, d8 = 256, 512
    X = data(n, d); X8 = q8(data(n, d8))
    # one remembered frame every 3 s of a day-long timeline repeated: n frames over n*3 s
    at = (np.arange(n) * 3000 + 1_700_000_000_000).astype(np.int64)
    db.executescript(f'''
      CREATE TABLE moments(id INTEGER PRIMARY KEY, at INTEGER, vec BLOB, text TEXT);
      CREATE INDEX moments_at ON moments(at);
      CREATE VIRTUAL TABLE v_float USING vec0(id INTEGER PRIMARY KEY, embedding FLOAT[{d}] distance_metric=cosine);
      CREATE VIRTUAL TABLE v_int8 USING vec0(id INTEGER PRIMARY KEY, embedding int8[{d8}] distance_metric=cosine);
      CREATE VIRTUAL TABLE v_bit USING vec0(id INTEGER PRIMARY KEY, embedding bit[{d}]);
      CREATE VIRTUAL TABLE fts USING fts5(text);''')
    words = ['gate', 'sign', 'car', 'tree', 'desk', 'keys', 'door', 'lamp', 'sheep', 'mug', 'chair', 'road']
    t0 = time.time()
    with db:
        for i in range(n):
            i1 = i + 1
            txt = f'Objects: {words[i % 12]} x{1 + i % 3}, {words[(i // 7) % 12]} x1. Place: {words[(i // 50) % 12]}'
            db.execute('INSERT INTO moments VALUES(?,?,?,?)', (i1, int(at[i]), X[i].tobytes(), txt))
            db.execute('INSERT INTO v_float VALUES(?,?)', (i1, X[i].tobytes()))
            db.execute('INSERT INTO v_int8 VALUES(?,vec_int8(?))', (i1, X8[i].tobytes()))
            db.execute('INSERT INTO v_bit VALUES(?,vec_bit(?))', (i1, bits(X[i])))
            db.execute('INSERT INTO fts(rowid, text) VALUES(?,?)', (i1, txt))
    ins = (time.time() - t0) / n * 1000
    db.commit(); size = os.path.getsize(path) / 1e6
    Qn = 60; qi = rng.integers(0, n, Qn)
    Q = unit(X[qi] + 0.2 * rng.normal(size=(Qn, d)).astype(np.float32) / np.sqrt(d))
    Q8 = q8(unit(X8[qi].astype(np.float32) + 5 * rng.normal(size=(Qn, d8)).astype(np.float32)))
    exact = [set(np.argsort(-(X @ q))[:10] + 1) for q in Q]
    res = {k: [] for k in ('flat', 'flat8', 'two-stage', 'window-day', 'window-hour', 'fts+flat')}; rec = {'flat': [], 'two-stage': []}
    for j, q in enumerate(Q):
        t = time.perf_counter()
        r = db.execute('SELECT id FROM v_float WHERE embedding MATCH ? AND k=50 ORDER BY distance', (q.tobytes(),)).fetchall()
        res['flat'].append(time.perf_counter() - t); rec['flat'].append(len(exact[j] & {x[0] for x in r[:10]}) / 10)
        t = time.perf_counter()
        db.execute('SELECT id FROM v_int8 WHERE embedding MATCH vec_int8(?) AND k=50 ORDER BY distance', (Q8[j].tobytes(),)).fetchall()
        res['flat8'].append(time.perf_counter() - t)
        t = time.perf_counter()
        cand = [x[0] for x in db.execute('SELECT id FROM v_bit WHERE embedding MATCH vec_bit(?) AND k=400 ORDER BY distance', (bits(q),)).fetchall()]
        r2 = db.execute(f'SELECT id, vec_distance_cosine(vec, ?) d FROM moments WHERE id IN ({",".join("?" * len(cand))}) ORDER BY d LIMIT 50', (q.tobytes(), *cand)).fetchall()
        res['two-stage'].append(time.perf_counter() - t); rec['two-stage'].append(len(exact[j] & {x[0] for x in r2[:10]}) / 10)
        mid = int(at[int(qi[j])])
        for name, span in (('window-day', DAY), ('window-hour', DAY // 24)):
            t = time.perf_counter()
            db.execute('SELECT id, vec_distance_cosine(vec, ?) d FROM moments WHERE at BETWEEN ? AND ? ORDER BY d LIMIT 50', (q.tobytes(), mid - span // 2, mid + span // 2)).fetchall()
            res[name].append(time.perf_counter() - t)
        t = time.perf_counter()
        db.execute('SELECT rowid FROM fts WHERE fts MATCH ? ORDER BY rank LIMIT 50', ('"gate"* OR "sign"*',)).fetchall()
        db.execute('SELECT id FROM v_float WHERE embedding MATCH ? AND k=50 ORDER BY distance', (q.tobytes(),)).fetchall()
        res['fts+flat'].append(time.perf_counter() - t)
    print(f'n={n}: insert {ins:.2f} ms/frame (4 indexes + fts), file {size:.0f} MB')
    for k, v in res.items():
        extra = f'  recall@10 {np.mean(rec[k]):.2f}' if k in rec else ''
        print(f'   {k:12} p50 {pct(np.array(v) * 1000, 50):7.1f} ms  p95 {pct(np.array(v) * 1000, 95):7.1f} ms{extra}')
    db.close(); os.remove(path)
