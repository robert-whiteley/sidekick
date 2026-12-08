"""The memory bench's questions, made from the SK test videos' truth files (scripts/video-fixtures/truth).
`find` questions ("when / where did I see X"): a frame inside one of the event windows is a hit. `count`
questions ("how many X"): the truth's number (birds and sheep within 2, as emu-score.py). `none`
questions ask for something that is in no video: the right answer is nothing found."""
import json, os
T = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'scripts', 'video-fixtures', 'truth') + '/'
def truth(v): return json.load(open(T + v + '.json'))
def ev(v, i): return next(e for e in truth(v)['events'] if e['id'] == i)
def win(v, *ids):
    out = []
    for i in ids:
        e = ev(v, i); out.append((e.get('hold0', e['t0']), e.get('hold1', e['t1'])))
    return out
W, D, K, S, T_, C = 'SK-WALK-01', 'SK-DESK-01', 'SK-KEYS-01', 'SK-SIGNS-01', 'SK-TREES-01', 'SK-COUNT-01'
def questions():
    q = []
    f = lambda v, qid, thing, wins: q.append(dict(id=qid, kind='find', video=v, thing=thing, wins=wins))
    c = lambda v, qid, thing, n, tol=0: q.append(dict(id=qid, kind='count', video=v, thing=thing, n=n, tol=tol))
    n = lambda v, qid, thing: q.append(dict(id=qid, kind='none', video=v, thing=thing))
    # walk
    f(W, 'R1', 'the permit holders only sign', win(W, 'sign-2'))
    f(W, 'R3', 'the dentist sign', win(W, 'sign-3'))
    f(W, 'F1', 'the Oakwood Primary School sign', win(W, 'sign-1'))
    f(W, 'R10', 'a gate', win(W, 'gate-1', 'gate-2', 'gate-3', 'gate-4', 'gate-5'))
    c(W, 'R4', 'gates', 5); c(W, 'C1', 'signs', 3)
    n(W, 'R8', 'a giraffe')
    # desk
    f(D, 'D1', 'my keys', win(D, 'keys-on-plate', 'keys-in-pocket'))
    f(D, 'D2', 'the red box', win(D, 'red-box'))
    f(D, 'D4', 'the book The Long Road Home', win(D, 'book'))
    f(D, 'D5', 'the card that says FLAT 12', win(D, 'card'))
    n(D, 'D7', 'a bicycle')
    # keys
    f(K, 'K1', 'my keys', win(K, 'keys-in-hand', 'keys-in-bowl', 'keys-on-desk'))
    f(K, 'K3', 'my sunglasses', win(K, 'sunglasses-on-sofa'))
    f(K, 'K4', 'the TV remote', win(K, 'remote-on-sofa'))
    f(K, 'K5', 'the kitchen', win(K, 'room-kitchen-1', 'room-kitchen-2'))
    f(K, 'K6', 'the living room', win(K, 'room-living'))
    f(K, 'K7', 'the study', win(K, 'room-study', 'room-study-2'))
    n(K, 'K8', 'a cat')
    # signs
    for i, org in enumerate(["St. Anne's Community Library", 'Brighton Road Surgery', 'Riverside Credit Union',
                             'Hargreaves & Sons Butchers', 'Westbridge Parish Council', 'Thornley Medical Practice',
                             'the road sign to Westbridge', 'Fletcher Plumbing van']):
        f(S, f'S{i + 1}', f'the {org} sign' if not org.startswith('the ') else org, win(S, f'sign-{i + 1}'))
    n(S, 'S9', 'a fire engine')
    # trees
    for i, sp in enumerate(['an oak tree', 'a pine tree', 'a birch tree', 'a palm tree', 'a weeping willow', 'an apple tree', 'a bare winter tree']):
        f(T_, f'T{i + 1}', sp, win(T_, f'tree-{i + 1}'))
    n(T_, 'T8', 'a motorbike')
    # count video
    f(C, 'C1f', 'a red car', win(C, 'car-1', 'car-3', 'car-4', 'car-6'))
    f(C, 'C2f', 'a flock of birds', win(C, 'birds'))
    f(C, 'C3f', 'sheep', win(C, 'sheep'))
    c(C, 'C3', 'cars', 7); c(C, 'C3r', 'red cars', 4); c(C, 'C3b', 'birds', 14, 2); c(C, 'C3s', 'sheep', 12, 2)
    c(C, 'C3l', 'lamp posts', 5); c(C, 'C3c', 'traffic cones', 8)
    n(C, 'C9', 'a helicopter')
    return q
def ocr_text(v, t):
    """What a perfect text reader would read in the frame at second t (the truth's text lines)."""
    out = []
    for e in truth(v)['events']:
        a, b = e.get('hold0', e['t0']), e.get('hold1', e['t1'])
        if a <= t <= b:
            out += e.get('text', []) + e.get('plaque', []) + ([e['org']] if e.get('org') else [])
    return ' '.join(out)
