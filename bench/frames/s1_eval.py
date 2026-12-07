"""S1 evaluation helpers: the SK fixture frames and queries, and the scoring.
Run s1_local.py (TinyCLIP) or s1_siglip2.py (SigLIP 2) after export_tinyclip.py; see docs/BENCH.md.
Frames: 1 per second of each SK video, 640 px JPEG (what the app keeps). Queries come from the
truth files; a hit is a top-k frame of the same video inside the event's hold window."""
import json, glob, os, numpy as np
HERE=os.path.dirname(os.path.abspath(__file__))
T=os.path.join(HERE,'..','..','scripts','video-fixtures','truth')+'/'
FR=os.environ.get('FRAMES','frames')+'/'
VIDS=['SK-DESK-01','SK-KEYS-01','SK-COUNT-01','SK-TREES-01','SK-WALK-01','SK-SIGNS-01']
def queries():
    q=[]
    for v in VIDS:
        for e in json.load(open(T+v+'.json'))['events']:
            k=e['kind']; a=e.get('hold0',e['t0']); b=e.get('hold1',e['t1'])
            if k=='place': t='a '+e['place']
            elif k=='object': t=e['what']+' '+e['where']
            elif k=='text': t='a '+('book titled '+e['title'] if 'title' in e else 'card that says '+e['text'][0])
            elif k=='sign': t='a sign that says '+(e['org'] or e['text'][0])
            elif k=='car': t='a '+e['colour']+' car'
            elif k=='flock': t='a group of '+e['what']
            elif k=='lamppost': t='a lamppost'
            elif k=='gate': t='a wooden gate'
            elif k=='tree': t='a '+e['species']+' tree'
            else: continue
            q.append((v,e['id'],k,t,a,b))
    return q
def frames():
    out=[]
    for v in VIDS:
        for i,f in enumerate(sorted(glob.glob(FR+v+'/*.jpg'))): out.append((v,i,f))  # frame i is at second i
    return out
def norm(x): return x/np.linalg.norm(x,axis=-1,keepdims=True)
