"""SK-TREES-01: seven kinds of tree on a park walk. Times and kinds come from truth/SK-TREES-01.json."""
import math
import random
from functools import lru_cache

from PIL import Image, ImageDraw

from .lib import *
from .street import slide

ID = 'SK-TREES-01'
TREES = [e for e in load_truth(ID)['events'] if e['kind'] == 'tree']
BARK = (104, 72, 44)
TW, TH = 700, 560


@lru_cache(maxsize=1)
def park_bg():
    full = Image.new('RGB', (W, H))
    full.paste(vgrad(W, 470, (130, 195, 238), (215, 235, 246)), (0, 0))
    d = ImageDraw.Draw(full)
    d.polygon([(0, 470), (0, 360), (220, 300), (480, 380), (760, 290), (1040, 370), (W, 320), (W, 470)], fill=(120, 160, 110))
    d.rectangle((0, 470, W, H), fill=(88, 150, 70))
    d.polygon([(380, H), (900, H), (760, 520), (520, 520)], fill=(196, 180, 140))  # path
    rnd = random.Random(3)
    for _ in range(300):
        x, y = rnd.randrange(W), rnd.randrange(480, H)
        d.line((x, y, x + 2, y - 8), fill=(70, 130, 56), width=2)
    return full


def tree_sprite(style, ev):
    spr = Image.new('RGBA', (TW, TH), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)
    base = (TW // 2, TH - 10)
    rnd = random.Random(11)

    def trunk(w, top, col=BARK):
        d.polygon([(base[0] - w, base[1]), (base[0] + w, base[1]), (base[0] + w * .6, top), (base[0] - w * .6, top)], fill=col)

    def blob(cx, cy, r, col):
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col)

    if style == 'oak':
        trunk(44, 280)
        d.line((base[0], 330, base[0] - 130, 230), fill=BARK, width=26)
        d.line((base[0], 330, base[0] + 130, 230), fill=BARK, width=26)
        for dx, dy, r in ((-190, 200, 120), (0, 130, 160), (190, 200, 120), (-90, 90, 110), (110, 90, 110), (-250, 270, 80), (250, 270, 80)):
            blob(TW // 2 + dx, dy + 40, r, (44, 108, 40))
        for dx, dy, r in ((-60, 130, 60), (110, 200, 54), (-170, 210, 46)):
            blob(TW // 2 + dx, dy + 40, r, (62, 134, 52))
    elif style == 'pine':
        trunk(22, 420, (84, 56, 36))
        for i in range(6):
            y = 20 + i * 70
            half = 70 + i * 28
            d.polygon([(TW // 2, y), (TW // 2 - half, y + 120), (TW // 2 + half, y + 120)], fill=(22 + i * 3, 84 + i * 4, 52), outline=(14, 60, 36))
    elif style == 'birch':
        trunk(20, 160, (236, 236, 230))
        for y in range(200, 540, 38):
            d.rectangle((base[0] - 18 + rnd.randrange(-2, 3), y, base[0] + 10 + rnd.randrange(0, 8), y + 7), fill=(40, 40, 40))
        d.line((base[0], 250, base[0] - 90, 140), fill=(230, 230, 224), width=10)
        d.line((base[0], 220, base[0] + 90, 110), fill=(230, 230, 224), width=10)
        for dx, dy, r in ((-100, 100, 70), (0, 60, 90), (100, 100, 70), (-40, 150, 60), (60, 150, 60)):
            blob(TW // 2 + dx, dy + 60, r, (150, 200, 90))
    elif style == 'palm':
        d.line((base[0], base[1], base[0] + 30, 300, base[0] + 10, 180), fill=(150, 112, 70), width=34)
        for y in range(190, 540, 36):
            d.line((base[0] - 14 + (540 - y) // 12, y, base[0] + 18 + (540 - y) // 12, y), fill=(110, 80, 50), width=4)
        cx, cy = base[0] + 10, 180
        for ang in (-170, -140, -110, -70, -40, -10, 20, 200):
            ex = cx + math.cos(math.radians(ang)) * 250
            ey = cy - math.sin(math.radians(ang)) * 120 + 70
            d.line((cx, cy, (cx + ex) / 2, cy - 60, ex, ey), fill=(40, 130, 56), width=18)
            d.line((cx, cy, ex, ey), fill=(60, 160, 70), width=8)
        blob(cx - 14, cy + 22, 16, (110, 70, 30))
        blob(cx + 14, cy + 22, 16, (110, 70, 30))
    elif style == 'willow':
        trunk(40, 220)
        blob(TW // 2, 160, 150, (110, 160, 70))
        for x in range(TW // 2 - 220, TW // 2 + 221, 14):
            top = 150 + abs(x - TW // 2) * -0.2
            ln = 280 - abs(x - TW // 2) * 0.4 + rnd.randrange(-30, 30)
            d.line((x, top + 60, x + rnd.randrange(-8, 8), top + 60 + ln), fill=(120, 172, 76), width=7)
    elif style == 'apple':
        trunk(38, 300)
        d.line((base[0], 330, base[0] - 110, 240), fill=BARK, width=22)
        d.line((base[0], 330, base[0] + 110, 240), fill=BARK, width=22)
        for dx, dy, r in ((-140, 200, 100), (0, 130, 120), (140, 200, 100), (0, 240, 90)):
            blob(TW // 2 + dx, dy + 30, r, (60, 130, 52))
        spots = [(-150, 200), (-80, 150), (-20, 220), (40, 130), (90, 210), (150, 190), (0, 290)]
        for dx, dy in spots[: ev.get('apples', 7)]:
            blob(TW // 2 + dx, dy + 30, 20, (210, 30, 30))
            d.ellipse((TW // 2 + dx - 8, dy + 12, TW // 2 + dx + 2, dy + 20), fill=(250, 150, 150))
    else:  # bare
        trunk(34, 260, (90, 66, 48))
        for ang, ln in ((-120, 230), (-80, 280), (-55, 230), (-150, 180), (-30, 170)):
            ex = base[0] + math.cos(math.radians(ang + 180)) * ln * -1
            ey = 300 + math.sin(math.radians(ang)) * ln * .9
            d.line((base[0], 300, ex, ey), fill=(90, 66, 48), width=16)
            d.line((ex, ey, ex + (ex - base[0]) * .25, ey - 70), fill=(90, 66, 48), width=8)
    return spr


@lru_cache(maxsize=None)
def tree_for(i):
    return tree_sprite(TREES[i]['style'], TREES[i])


def plaque(ev):
    w, h = 300, 100
    spr = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=8, fill=(40, 54, 44), outline=(200, 200, 190), width=3)
    d.text((w / 2, 34), ev['plaque'][0], font=font(26, True), fill=(240, 240, 230), anchor='mm')
    d.text((w / 2, 70), ev['plaque'][1], font=font(18, False), fill=(240, 240, 230), anchor='mm')
    return spr


def draw(t):
    img = park_bg().copy()
    for i, ev in enumerate(TREES):
        if not between(t, ev['t0'] - 0.01, ev['t1'] + 0.01):
            continue
        spr = tree_for(i)
        x = slide(t, ev['t0'], ev['hold0'], ev['hold1'], ev['t1'], TW, 0)
        img.paste(spr, (int(x - TW / 2), 130), spr)
        if ev.get('plaque'):
            p = plaque(ev)
            img.paste(p, (int(x + 40 - p.width / 2), 560), p)
    return img
