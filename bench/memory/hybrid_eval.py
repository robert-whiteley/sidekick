"""Memory recall bench: the picture-vector search the app has today against caption search, a hybrid of
both, and Gemma checking the top few frames at question time, on the SK test videos.

  python hybrid_eval.py plan  VECTORS.npz CAPTIONS.jsonl WORK_DIR   questions' rankings and the Gemma looks they need
  python hybrid_eval.py looks MODEL.litertlm FRAMES_DIR WORK_DIR    Gemma's yes/no and counts on those frames (cached)
  python hybrid_eval.py score VECTORS.npz CAPTIONS.jsonl WORK_DIR   the table

Methods (each also with Gemma's looks, "+look"):
  today   the app's own: per-space confident gate (median + 3 deviations, near the best) on TinyCLIP, EmbeddingGemma
          picture vectors and the words read in the frame, merged by reciprocal rank
  pic     picture vectors and words fused by reciprocal rank, an adaptive per-question bar (robust z-score)
  cap     the structured description (Gemma) as a text vector, and its words, fused the same way
  hybrid  picture vectors, description vector and words fused, with the neighbours' evidence (frames 2 s apart)
  lazy-N  pic, then the descriptions of only its top N frames (written at question time) added to the fusion
Frames are every 2nd second of each video, one video's frames at a time (the app searches a window the
question names; with the whole store a video is a stretch of a day). Words: a perfect text reader (the
truth's sign text) stands in for OCR for every method, so no method is favoured by the reader.
"""
import json, os, re, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import questions as Q

POOLED = bool(os.environ.get('POOLED'))   # search every video's frames at once, as one memory (else one video at a time)
EMBED_Q = lambda s: f'task: search result | query: {s}'
EMBED_D = lambda s: f'title: none | text: {s}'
STOP = set('a an and are as at be but by did do does for from had has have he her his how i in is it me my of on or our she so that the their them they this to was we were what when where which who why with you your'.split())

def words(q): return [w for w in re.sub(r'[^a-z0-9 ]', ' ', q.lower()).split() if len(w) > 1 and w not in STOP]
def word_score(q, doc):
    """FTS5-like: the share of the question's significant words found (prefix match) in the text."""
    ws = words(q); toks = re.sub(r'[^a-z0-9 ]', ' ', doc.lower()).split()
    if not ws or not toks: return 0.0
    return sum(any(t.startswith(w) for t in toks) for w in ws) / len(ws)

def zs(s):
    med = np.median(s); mad = np.median(np.abs(s - med)) or 0.01
    return (s - med) / (1.4826 * mad)

def conf_gate(sims, floor=0.12, near=0.06):
    """src/memory/recall-logic.ts confidentMatches + confidenceThreshold."""
    med = np.median(sims); mad = np.median(np.abs(sims - med)) or 0.01
    thr = max(floor, med + 3 * 1.4826 * mad)
    top = sims.max()
    return [i for i in np.argsort(-sims)[:60] if sims[i] >= thr and sims[i] >= top - near]

def rrf(lists, k=60, weights=None):
    """lists: arrays of frame indexes best first. Returns {idx: score}."""
    sc = {}
    for li, l in enumerate(lists):
        w = 1.0 if weights is None else weights[li]
        for r, i in enumerate(l): sc[i] = sc.get(i, 0) + w / (k + r + 1)
    return sc

def sightings(idx, t, gap=8):
    out = []; end = -1e9
    for i in sorted(idx, key=lambda i: (t[i])):
        if t[i] - end > gap or not out: out.append(i)
        end = t[i]
    return out

def parse_caption(reply):
    d = {}
    for ln in reply.split('\n'):
        m = re.match(r'\s*(Objects|Text|People|Place|Action)\s*:\s*(.*)', ln, re.I)
        if m: d[m.group(1).lower()] = m.group(2).strip()
    def none(x): return not x or re.fullmatch(r'(none|n/a|no text|unknown|-)\.?', x.strip(), re.I)
    parts = []
    for k, lab in (('objects', 'Objects'), ('text', 'Text'), ('people', 'People'), ('place', 'Place'), ('action', 'Action')):
        if not none(d.get(k)): parts.append(f'{lab}: {d[k]}')
    return ' · '.join(parts)

class Corpus:
    def __init__(self, vec, caps):
        z = np.load(vec); self.v = z['videos']; self.t = z['t']; self.tc = z['tinyclip']; self.eg = z['egemma']
        self.tc = self.tc / np.linalg.norm(self.tc, axis=1, keepdims=True)
        self.ms_tinyclip = float(np.median(z['ms_tinyclip'])); self.ms_egemma = float(np.median(z['ms_egemma']))
        self.cap = {}; self.cap_secs = []; self.cap_tok = []
        for l in open(caps):
            r = json.loads(l); self.cap[(r['video'], r['t'])] = parse_caption(r['reply']); self.cap_secs.append(r['secs']); self.cap_tok.append((r['prompt_tokens'], r['out_tokens']))
        self.ocr = [Q.ocr_text(v, t) for v, t in zip(self.v, self.t)]
        self.doc = [self.cap.get((v, t), '') for v, t in zip(self.v, self.t)]

def engines(threads=2):
    import litert_lm, onnxruntime as ort
    from litert_lm import EmbeddingEngine
    from clip_tok import ClipTokenizer
    S = os.environ.get('SCRATCH', '/tmp/claude-0/-home-user/533a3466-e179-5bec-b1cf-cadef7a21096/scratchpad/')
    litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
    eg = EmbeddingEngine(os.environ.get('EMBED_MODEL', 'models/embeddinggemma.litertlm'), backend=litert_lm.interfaces.CPU(thread_count=threads), vision_backend=litert_lm.interfaces.CPU(thread_count=1))
    so = ort.SessionOptions(); so.intra_op_num_threads = 1
    ts = ort.InferenceSession(S + 'tinyclip39_txt_int8.onnx', so); tok = ClipTokenizer(S + 'rel/clip-bpe-merges.txt')
    return eg, ts, tok

def plan(vec, caps, work):
    from litert_lm import EmbeddingOptions
    c = Corpus(vec, caps); eg, ts, tok = engines(); o = EmbeddingOptions(normalize=True, output_size=256)
    qs = Q.questions(); os.makedirs(work, exist_ok=True)
    emb = lambda s: np.array(eg.compute_embedding(s, o).embedding, np.float32)
    capv = np.zeros((len(c.v), 256), np.float32); has = np.zeros(len(c.v), bool)
    for i, d in enumerate(c.doc):
        if d: capv[i] = emb(EMBED_D(d)); has[i] = True
    np.savez(work + '/capvecs.npz', capv=capv, has=has)
    qv = {}
    for q in qs:
        tq = np.array(ts.run(None, {'input_ids': np.array([tok.ids(q['thing'])], np.int64)})[0][0], np.float32)
        qv[q['id']] = dict(tc=(tq / np.linalg.norm(tq)).tolist(), eg=emb(EMBED_Q(q['thing'])).tolist())
    json.dump(qv, open(work + '/queryvecs.json', 'w'))
    print('planned', len(qs), 'questions;', int(has.sum()), 'descriptions embedded')

def rankings(c, work, q, method):
    """-> dict(order=[frame idx best first], conf=[idx the method is sure of], found=bool)."""
    cv = np.load(work + '/capvecs.npz'); qv = json.load(open(work + '/queryvecs.json'))[q['id']]
    idx = np.arange(len(c.v)) if POOLED and q['kind'] != 'count' else np.where(c.v == q['video'])[0]; t = c.t
    s_tc = c.tc[idx] @ np.array(qv['tc']); s_eg = c.eg[idx] @ np.array(qv['eg'])
    has = cv['has'][idx]; s_cap = np.where(has, cv['capv'][idx] @ np.array(qv['eg']), np.nan)
    w_ocr = np.array([word_score(q['thing'], c.ocr[i]) for i in idx])
    w_cap = np.array([word_score(q['thing'], c.ocr[i] + ' ' + c.doc[i]) for i in idx])
    def order(s): return list(np.argsort(-np.nan_to_num(s, nan=-9)))
    def wlist(w): return [i for i in np.argsort(-w, kind='stable') if w[i] > 0.5]
    def zc(s):
        z = np.full(len(s), -9.0); ok = ~np.isnan(s)
        if ok.sum() >= 3: z[ok] = zs(s[ok])
        return z
    loc = lambda l: [int(idx[i]) for i in l]
    if method == 'today':
        spaces = [conf_gate(s_tc), conf_gate(s_eg), wlist(w_ocr)]
        spaces = [sp for sp in spaces if len(sp)]
        if spaces:
            sc = rrf([sorted(sp, key=lambda i: -(s_tc[i] if False else 1)) for sp in spaces])
            ordr = [i for i, _ in sorted(sc.items(), key=lambda x: -x[1])]
            return dict(order=loc(ordr), conf=loc(ordr), found=True)
        best = np.maximum(s_tc, s_eg); return dict(order=loc(order(best)), conf=[], found=False)
    if method in ('pic', 'cap', 'hybrid'):
        lists, zl = [], []
        if method in ('pic', 'hybrid'): lists += [order(s_tc), order(s_eg)]; zl += [zc(s_tc), zc(s_eg)]
        if method in ('cap', 'hybrid') and has.sum() >= 3: lists += [order(s_cap)]; zl += [zc(s_cap)]
        w = w_ocr if method == 'pic' else w_cap
        lists.append(wlist(w) or order(w)[:0]); zl.append(np.where(w > 0.5, 9.0, -9.0))
        sc = rrf([l for l in lists if len(l)])
        F = np.array([sc.get(i, 0) for i in range(len(idx))])
        if method == 'hybrid':  # the neighbours' evidence: a frame 2 s from a strong match is likely the same thing
            P = np.r_[0, F[:-1]]; N = np.r_[F[1:], 0]; F = F + 0.5 * np.maximum(P, N)
        z = np.max(np.stack(zl), axis=0)
        conf = [i for i in np.argsort(-F) if z[i] >= 3.0]
        return dict(order=loc(list(np.argsort(-F))), conf=loc(conf), found=bool(conf), z_top=float(z[int(np.argmax(F))]), z_max=float(z.max()), votes_top=int(sum(zz[int(np.argmax(F))] >= 3 for zz in zl)))
    if method.startswith('lazy'):
        n = int(method[4:]); base = rankings(c, work, q, 'pic'); top = [int(np.where(idx == i)[0][0]) for i in base['order'][:n]]
        sub = np.full(len(idx), np.nan); sub[top] = s_cap[top]
        lists = [order(s_tc), order(s_eg), wlist(w_cap)]
        cl = [i for i in order(sub) if i in top]; lists.append(cl)
        sc = rrf([l for l in lists if len(l)]); F = np.array([sc.get(i, 0) for i in range(len(idx))])
        conf = [i for i in np.argsort(-F) if base['found'] and i in set(int(np.where(idx == j)[0][0]) for j in base['conf'])]
        return dict(order=loc(list(np.argsort(-F))), conf=loc(conf), found=base['found'])
    raise ValueError(method)

METHODS = ['today', 'pic', 'cap', 'hybrid', 'lazy4', 'lazy8']
LOOKED = ['today', 'pic', 'hybrid']   # the methods Gemma checks the top frames of (the others lost on retrieval already)
TOP_LOOK = 3; COUNT_LOOKS = 10

def count_candidates(c, r, q):
    """The frames Gemma counts in: the frames the method is sure of, or when none are, its best 10 (a
    bar is no guide for a thing the picture model barely sees); at most COUNT_LOOKS, spread through time."""
    cand = r['conf'] if r['conf'] else r['order'][:COUNT_LOOKS]
    cand = sorted(cand, key=lambda i: c.t[i])
    if len(cand) > COUNT_LOOKS: cand = [cand[round(j * (len(cand) - 1) / (COUNT_LOOKS - 1))] for j in range(COUNT_LOOKS)]
    return cand

def needed_looks(c, work):
    need = set()
    for q in Q.questions():
        for m in LOOKED:
            r = rankings(c, work, q, m)
            if q['kind'] == 'count':
                for i in count_candidates(c, r, q): need.add(('count', q['video'], int(c.t[i]), q['thing']))
            else:
                for i in r['order'][:TOP_LOOK]: need.add(('yes', q['video'], int(c.t[i]), q['thing']))
    return sorted(need)

def looks(model, frames, work, vec, caps):
    import litert_lm
    c = Corpus(vec, caps); cache_p = work + '/looks.jsonl'
    have = {}
    if os.path.exists(cache_p):
        for l in open(cache_p): r = json.loads(l); have[(r['kind'], r['video'], r['t'], r['thing'])] = r
    todo = [n for n in needed_looks(c, work) if n not in have]
    print(len(todo), 'looks to run,', len(have), 'cached', flush=True)
    litert_lm.set_min_log_severity(litert_lm.LogSeverity.ERROR)
    eng = litert_lm.Engine(model, backend=litert_lm.interfaces.CPU(thread_count=4), max_num_tokens=4096, max_num_images=1,
                           max_vision_tokens_per_image=280, vision_backend=litert_lm.interfaces.CPU(thread_count=4))
    for n, (kind, video, t, thing) in enumerate(todo):
        f = f'{frames}/{video}/{t + 1:04d}.jpg'
        p = f'Does this image show {thing}? Answer only yes or no.' if kind == 'yes' else f'How many {thing} are in this image? Answer with one number only.'
        t0 = time.time()
        cv = eng.create_conversation(max_output_tokens=4, visual_token_budget=140)
        m = cv.send_message({'role': 'user', 'content': [{'type': 'image', 'path': f}, {'type': 'text', 'text': p}]}); cv.close()
        reply = ''.join(x.get('text', '') for x in m['content'])
        open(cache_p, 'a').write(json.dumps(dict(kind=kind, video=video, t=t, thing=thing, reply=reply, secs=round(time.time() - t0, 2))) + '\n')
        if n % 20 == 0: print(n, len(todo), flush=True)

def count_reply(r):
    r = r.strip().lower(); m = re.search(r'\d+', r)
    if m: return int(m.group())
    if re.match(r'\W*(no|none)\b', r): return 0
    W = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split()
    for w in re.findall(r'[a-z]+', r):
        if w in W: return W.index(w)
    return None

def caption_counts(c, idx, thing):
    """Per frame, how many of `thing` the description says ('gate x2'), by its Objects line: the ingest-caption way to count."""
    stem = lambda w: re.sub(r's$', '', w)
    want = [stem(w) for w in words(thing)]
    out = []
    for i in idx:
        m = re.search(r'Objects:\s*([^·]*)', c.doc[i])
        if not m: continue
        n = 0
        for part in m.group(1).split(','):
            mm = re.match(r'\s*(.+?)\s*x\s*(\d+)\s*$', part)
            if mm and all(any(stem(t).startswith(w) or w.startswith(stem(t)) for t in re.findall(r'[a-z]+', mm.group(1).lower())) for w in want):
                n += int(mm.group(2))
        out.append((int(c.t[i]), n))
    return out

def glance_count(items):
    """src/memory/recall-logic.ts glanceCount, over frames 2 s apart: add only what is more than the picture before."""
    total = prev = 0; prev_end = -1e9
    for t, n in sorted(items):
        if t - prev_end > 8: prev = 0
        total += max(0, n - prev); prev = n; prev_end = t
    return total

def score(vec, caps, work):
    c = Corpus(vec, caps); looksd = {}
    for l in open(work + '/looks.jsonl'):
        r = json.loads(l); looksd[(r['kind'], r['video'], r['t'], r['thing'])] = r
    qs = Q.questions(); rows = {}; per = {}
    look_secs = np.median([r['secs'] for r in looksd.values()])
    for m in METHODS:
        for variant in ('', '+look', '+delta', '+cap'):
            if variant == '+cap' and m != 'cap': continue
            if variant in ('+look', '+delta') and m not in LOOKED: continue
            find1 = find3 = nfind = cnt_ok = ncnt = fp = nnone = 0; calls = []; errs = []
            for q in qs:
                r = rankings(c, work, q, m); t = c.t; hit = lambda i: c.v[i] == q['video'] and any(a - 1 <= t[i] <= b + 1 for a, b in q.get('wins', []))
                ncall = 0
                if variant in ('+cap', '+delta') and q['kind'] != 'count': continue
                if q['kind'] == 'find':
                    order = r['order']
                    if variant == '+look':
                        yes = []
                        for i in order[:TOP_LOOK]:
                            ncall += 1
                            if looksd[('yes', q['video'], int(t[i]), q['thing'])]['reply'].lower().lstrip(' .').startswith('yes'):
                                yes.append(i); break   # one confirmed frame answers where / when
                        order = yes + [i for i in order if i not in yes]
                    nfind += 1; find1 += hit(order[0]); find3 += any(hit(i) for i in order[:3])
                elif q['kind'] == 'none':
                    nnone += 1
                    if variant == '+look':
                        ok = False
                        for i in r['order'][:TOP_LOOK]:
                            ncall += 1
                            if looksd[('yes', q['video'], int(t[i]), q['thing'])]['reply'].lower().lstrip(' .').startswith('yes'): ok = True; break
                        fp += ok
                    else: fp += r['found']
                else:
                    ncnt += 1
                    if variant == '+cap':
                        n = glance_count(caption_counts(c, np.where(c.v == q['video'])[0], q['thing']))
                    elif variant in ('+look', '+delta'):
                        cand = count_candidates(c, r, q); items = []; seen = []
                        for i in cand:
                            ncall += 1; n = count_reply(looksd[('count', q['video'], int(t[i]), q['thing'])]['reply'])
                            if n is not None: items.append((int(t[i]), n))
                            if n: seen.append(i)
                        if variant == '+delta': n = glance_count(items) if items else 0
                        else: n = max(len(sightings(seen, t)), max([x[1] for x in items], default=0))   # the app's rule: sightings, or the most in one picture
                    else:
                        n = len(sightings(r['conf'], t)) if r['conf'] else 0
                    errs.append(abs(n - q['n'])); cnt_ok += abs(n - q['n']) <= q['tol']
                    per[(m, variant, q['id'])] = n
                calls.append(ncall)
            rows[(m, variant)] = dict(find1=find1 / max(nfind, 1), find3=find3 / max(nfind, 1), count=cnt_ok / ncnt, mae=float(np.mean(errs)), fp=fp / max(nnone, 1), looks=float(np.mean(calls)))
    print(f"{'method':14} find@1 find@3 count-exact count-MAE false-found looks/q")
    for (m, v), r in rows.items():
        if v in ('+cap', '+delta'): r.update(find1=float('nan'), find3=float('nan'), fp=float('nan'))
        print(f"{m + v:14} {r['find1']:.2f}   {r['find3']:.2f}   {r['count']:.2f}        {r['mae']:.1f}       {r['fp']:.2f}        {r['looks']:.1f}")
    print(f'\nGemma look median {look_secs:.1f} s on this CPU; caption median {np.median(c.cap_secs):.1f} s; tinyclip {c.ms_tinyclip:.0f} ms, embeddinggemma image {c.ms_egemma:.0f} ms (contended)')
    print('counts per question:', {f'{m}{v}:{k}': n for (m, v, k), n in per.items() if m in ('today', 'pic', 'hybrid', 'cap')})
    json.dump({f'{m}{v}': r for (m, v), r in rows.items()}, open(work + '/result.json', 'w'), indent=1)

if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'plan': plan(*sys.argv[2:5])
    elif cmd == 'looks': looks(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6])
    elif cmd == 'score': score(*sys.argv[2:5])
