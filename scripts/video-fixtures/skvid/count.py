"""SK-COUNT-01: groups with exact numbers (cars, birds, sheep, lamp posts, cones). From truth/SK-COUNT-01.json."""
import random
from functools import lru_cache

from PIL import Image, ImageDraw

from .lib import *
from .street import street_bg

ID = 'SK-COUNT-01'
EV = load_truth(ID)['events']
COL = {'red': (200, 34, 34), 'blue': (36, 84, 190)}


@lru_cache(maxsize=2)
def car(colour):
    c = COL[colour]

    def f(d):
        d.rounded_rectangle((0, 60, 300, 130), radius=22, fill=c, outline=(20, 20, 20), width=3)
        d.polygon([(55, 62), (95, 12), (210, 12), (250, 62)], fill=c, outline=(20, 20, 20))
        d.polygon([(72, 58), (102, 22), (150, 22), (150, 58)], fill=(170, 210, 235))
        d.polygon([(158, 58), (158, 22), (205, 22), (236, 58)], fill=(170, 210, 235))
        for cx in (68, 232):
            d.ellipse((cx - 28, 100, cx + 28, 156), fill=(24, 24, 24))
            d.ellipse((cx - 11, 117, cx + 11, 139), fill=(170, 170, 170))
        d.rectangle((282, 76, 298, 92), fill=(250, 230, 120))
    return sprite(310, 160, f)


@lru_cache(maxsize=1)
def bird():
    def f(d):
        d.ellipse((6, 14, 58, 52), fill=(40, 40, 46))
        d.ellipse((46, 8, 72, 32), fill=(40, 40, 46))
        d.polygon([(70, 16), (86, 22), (70, 26)], fill=(240, 170, 40))
        d.polygon([(6, 28), (-14, 16), (6, 40)], fill=(30, 30, 36))
        d.ellipse((58, 14, 64, 20), fill=(255, 255, 255))
        d.line((28, 52, 28, 66), fill=(220, 140, 40), width=3)
        d.line((40, 52, 40, 66), fill=(220, 140, 40), width=3)
    return sprite(100, 72, f)


@lru_cache(maxsize=1)
def sheep():
    def f(d):
        for cx, cy, r in ((40, 40, 28), (70, 30, 30), (100, 38, 28), (60, 56, 28), (90, 56, 26), (30, 60, 20)):
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(246, 246, 240), outline=(200, 200, 194), width=2)
        d.ellipse((118, 34, 150, 66), fill=(50, 46, 44))
        d.line((50, 80, 50, 104), fill=(50, 46, 44), width=7)
        d.line((98, 80, 98, 104), fill=(50, 46, 44), width=7)
    return sprite(160, 110, f)


@lru_cache(maxsize=1)
def cone():
    def f(d):
        d.polygon([(30, 0), (50, 0), (66, 104), (14, 104)], fill=(250, 110, 20), outline=(140, 60, 10))
        d.polygon([(26, 36), (54, 36), (58, 56), (22, 56)], fill=(250, 250, 250))
        d.rectangle((0, 100, 80, 112), fill=(40, 40, 40))
    return sprite(80, 114, f)


@lru_cache(maxsize=1)
def lamp():
    def f(d):
        d.rectangle((38, 70, 50, 520), fill=(70, 74, 80))
        d.rectangle((26, 500, 62, 520), fill=(50, 54, 60))
        d.line((44, 70, 44, 40), fill=(70, 74, 80), width=10)
        d.polygon([(10, 40), (80, 40), (66, 16), (24, 16)], fill=(60, 64, 70))
        d.ellipse((22, 36, 68, 54), fill=(255, 240, 170))
    return sprite(90, 530, f)


def layout(n, seed, x0, y0, x1, y1, min_d):
    rnd = random.Random(seed)
    pts = []
    while len(pts) < n:
        p = (rnd.randrange(x0, x1), rnd.randrange(y0, y1))
        if all(abs(p[0] - q[0]) + abs(p[1] - q[1]) * 1.6 > min_d for q in pts):
            pts.append(p)
    return sorted(pts, key=lambda p: p[1])


FIELD = None


def field(t):
    img = Image.new('RGB', (W, H))
    img.paste(vgrad(W, 330, (130, 195, 238), (215, 235, 246)), (0, 0))
    d = ImageDraw.Draw(img)
    d.polygon([(0, 330), (0, 270), (300, 230), (640, 290), (980, 235), (W, 280), (W, 330)], fill=(110, 150, 100))
    d.rectangle((0, 330, W, H), fill=(92, 156, 72))
    return img


def fade(ev, t):
    return ramp(t, ev['t0'], ev['hold0']) * (1 - ramp(t, ev['hold1'], ev['t1']))


def draw(t):
    img = street_bg().copy()
    for ev in EV:
        if not between(t, ev['t0'], ev['t1']):
            continue
        k = ev['kind']
        if k == 'car':
            x = lerp(-200, W + 200, (t - ev['t0']) / (ev['t1'] - ev['t0']))
            img.paste(car(ev['colour']), (int(x - 155), 470 + (int(ev['id'].split('-')[1]) % 3) * 6), car(ev['colour']))
    for ev in EV:
        if ev['kind'] == 'lamppost' and between(t, ev['t0'], ev['t1']):
            x = lerp(W + 100, -100, (t - ev['t0']) / (ev['t1'] - ev['t0']))
            img.paste(lamp(), (int(x - 45), 70), lamp())
    for ev in EV:
        if ev['kind'] != 'flock' or not between(t, ev['t0'], ev['t1']):
            continue
        a = fade(ev, t)
        bg = field(t)
        img = Image.blend(img, bg, a)
        if ev['what'] == 'birds':
            pts = layout(ev['n'], 5, 120, 420, 1140, 680, 150)
            spr, sc = bird(), 1.1
        elif ev['what'] == 'sheep':
            pts = layout(ev['n'], 6, 150, 380, 1100, 660, 215)
            spr, sc = sheep(), 1.1
        else:
            pts = [(110 + i * 150, 520) for i in range(ev['n'])]
            spr, sc = cone(), 1.4
        for x, y in pts:
            paste(img, spr, x, y, 0, sc, a)
    return img
