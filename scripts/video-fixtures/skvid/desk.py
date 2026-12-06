"""SK-DESK-01: a desk seen from above. Keys left in a coat pocket, a covered box, a book title, a
card with a number, four mugs placed and removed. Ground truth: truth/SK-DESK-01.json."""
import random
from functools import lru_cache

from PIL import Image, ImageDraw

from .lib import *

ID = 'SK-DESK-01'
PLATE = (260, 420)
POCKET = (1070, 430)  # centre of the coat pocket opening
MUGS = [  # (x, y, colour, placed at, removed at)
    (190, 560, (240, 240, 235), 62, 78),
    (390, 600, (240, 200, 60), 66, 80),
    (590, 560, (40, 150, 150), 70, 82),
    (790, 600, (230, 120, 160), 74, 84),
]


@lru_cache(maxsize=1)
def table():
    img = Image.new('RGB', (W, H), (158, 112, 72))
    d = ImageDraw.Draw(img)
    rnd = random.Random(7)
    for x in range(0, W, 160):
        d.line((x, 0, x, H), fill=(120, 82, 50), width=3)
    for _ in range(420):
        x, y = rnd.randrange(W), rnd.randrange(H)
        d.line((x, y, x + rnd.randrange(40, 160), y + rnd.randrange(-3, 4)), fill=(150 + rnd.randrange(-12, 12), 104, 66), width=1)
    return img


@lru_cache(maxsize=1)
def coat():
    def f(d):
        d.rounded_rectangle((0, 0, 330, 640), radius=28, fill=(66, 72, 86), outline=(40, 44, 54), width=4)
        d.polygon([(0, 0), (120, 0), (165, 120), (60, 180)], fill=(84, 92, 108))
        d.polygon([(330, 0), (210, 0), (165, 120), (270, 180)], fill=(84, 92, 108))
        d.line((165, 120, 165, 640), fill=(40, 44, 54), width=5)
        for y in (220, 300, 380):
            d.ellipse((150, y, 180, y + 30), fill=(30, 32, 40))
        d.rounded_rectangle((70, 380, 250, 520), radius=10, fill=(52, 58, 70), outline=(34, 38, 46), width=4)  # pocket
        d.rounded_rectangle((64, 372, 256, 418), radius=10, fill=(78, 86, 102), outline=(34, 38, 46), width=4)  # flap
    return sprite(330, 640, f)


@lru_cache(maxsize=1)
def plate():
    def f(d):
        d.ellipse((0, 0, 240, 240), fill=(70, 110, 205), outline=(40, 70, 150), width=4)
        d.ellipse((26, 26, 214, 214), fill=(86, 128, 222), outline=(60, 96, 190), width=3)
    return sprite(240, 240, f)


@lru_cache(maxsize=None)
def mug(col):
    def f(d):
        d.ellipse((0, 0, 150, 150), fill=col, outline=(60, 60, 60), width=3)
        d.rounded_rectangle((128, 50, 176, 100), radius=22, outline=col, width=12)
        d.ellipse((16, 16, 134, 134), fill=(70, 40, 20), outline=(40, 40, 40), width=2)
        d.ellipse((34, 30, 70, 52), fill=(100, 66, 40))
    return sprite(180, 150, f)


@lru_cache(maxsize=1)
def redbox():
    def f(d):
        d.rectangle((0, 0, 220, 160), fill=(205, 38, 38), outline=(120, 20, 20), width=4)
        d.rectangle((0, 0, 220, 40), fill=(224, 62, 62), outline=(120, 20, 20), width=4)
        d.rectangle((92, 0, 128, 160), fill=(235, 220, 90))
    return sprite(220, 160, f)


@lru_cache(maxsize=1)
def cloth():
    def f(d):
        d.polygon([(10, 40), (60, 0), (230, 14), (280, 70), (270, 170), (210, 214), (50, 206), (0, 140)], fill=(184, 194, 212), outline=(130, 140, 160), width=3)
        for x0, y0, x1, y1 in ((60, 30, 90, 190), (150, 20, 170, 200), (220, 50, 245, 180)):
            d.line((x0, y0, x1, y1), fill=(160, 170, 190), width=4)
    return sprite(290, 220, f)


@lru_cache(maxsize=1)
def book():
    def f(d):
        d.rectangle((0, 0, 380, 520), fill=(28, 72, 60), outline=(10, 36, 30), width=6)
        d.rectangle((0, 0, 28, 520), fill=(18, 52, 42))
    spr = sprite(380, 520, f)
    dr = ImageDraw.Draw(spr)
    for i, line in enumerate(('THE LONG', 'ROAD', 'HOME')):
        dr.text((205, 150 + i * 62), line, font=font(50, True, True), fill=(228, 196, 96), anchor='mm')
    dr.line((100, 330, 310, 330), fill=(228, 196, 96), width=3)
    dr.text((205, 380), 'A NOVEL BY M. OKAFOR', font=font(20, False, True), fill=(228, 196, 96), anchor='mm')
    return spr


@lru_cache(maxsize=1)
def card():
    spr = sprite(600, 330, lambda d: d.rounded_rectangle((0, 0, 600, 330), radius=18, fill=(250, 250, 246), outline=(160, 160, 160), width=4))
    ImageDraw.Draw(spr).text((300, 165), 'FLAT 12', font=font(118, True), fill=(20, 20, 20), anchor='mm')
    return spr


def draw(t):
    img = table().copy()
    # coat on the chair, right
    shadow(img, (900, 90, 1250, 700), 60, (10, 14))
    paste(img, coat(), 1075, 360)
    # blue plate left, with its keys until they are taken
    shadow(img, (140, 300, 380, 540), 70)
    paste(img, plate(), *PLATE)
    # keys' path: on the plate, hand takes them 10..12.5, carries to the pocket 12.5..15, drops 15..16
    keys_xy, keys_ang = None, 0
    if t < 10.4:
        keys_xy, keys_ang = (PLATE[0] - 8, PLATE[1] - 6), 18
    elif t < 15.3:
        k = ramp(t, 12.4, 15.0)
        keys_xy = lerp2((PLATE[0] - 8, PLATE[1] - 6), (POCKET[0], POCKET[1] - 40), k)
        keys_ang = lerp(18, -8, k)
    else:
        keys_xy, keys_ang = (POCKET[0], POCKET[1] - 18 + 18 * ramp(t, 15.3, 16.3)), -8  # sinks into the pocket, ring sticking out
    if t >= 15.3:
        # the pocket's front covers the keys' blades: draw the keys, then the pocket flap over them
        draw_keys(img, keys_xy[0], keys_xy[1], keys_ang, 1.0)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((1005, 468, 1135, 536), radius=10, fill=(52, 58, 70), outline=(34, 38, 46), width=4)
    else:
        draw_keys(img, keys_xy[0], keys_xy[1], keys_ang, 1.0)
    # hand: in from below to the plate (9..10.4), with the keys to the pocket (12.4..15.3), out (16..18)
    hand = None
    if between(t, 8.8, 18.5):
        if t < 10.4:
            hand = lerp2((PLATE[0], 900), (PLATE[0] + 6, PLATE[1] + 50), ramp(t, 8.8, 10.4))
        elif t < 12.4:
            hand = (PLATE[0] + 6, PLATE[1] + 50)
        elif t < 15.3:
            hand = lerp2((PLATE[0] + 6, PLATE[1] + 50), (POCKET[0], POCKET[1] + 40), ramp(t, 12.4, 15.0))
        else:
            hand = lerp2((POCKET[0], POCKET[1] + 40), (POCKET[0] + 40, 950), ramp(t, 16.2, 18.5))
        draw_hand(img, hand[0], hand[1], 0, 1.0)
    # red box slides in 22..26, cloth lowered 30..33 and stays
    if t >= 22:
        y = lerp(-200, 330, ramp(t, 22, 26))
        if t < 30.6:
            shadow(img, (420, y - 80, 640, y + 80), 60)
            paste(img, redbox(), 530, y)
    if t >= 30:
        k = ramp(t, 30, 33)
        paste(img, cloth(), 530, 330, 0, lerp(1.35, 1.0, k), k)
    # book 40..48: slides up from the bottom, held, and away
    if between(t, 40, 49):
        y = lerp(980, 380, ramp(t, 40, 42.5)) if t < 46 else lerp(380, 980, ramp(t, 47, 49))
        shadow(img, (450, y - 240, 830, y + 260), 60)
        paste(img, book(), 640, y)
        draw_hand(img, 640, y + 300, 0, 1.0)
    # card 52..58
    if between(t, 52, 59):
        y = lerp(980, 340, ramp(t, 52, 54)) if t < 57 else lerp(340, 980, ramp(t, 57, 59))
        shadow(img, (340, y - 150, 940, y + 170), 60)
        paste(img, card(), 640, y)
        draw_hand(img, 640, y + 250, 0, 1.0)
    # mugs
    for x, y, col, on, off in MUGS:
        if t < on or t >= off:
            if not (on <= t < off + 0.8):
                continue
        s = ramp(t, on, on + 0.6) if t < off else 1 - ramp(t, off, off + 0.7)
        if s <= 0.02:
            continue
        shadow(img, (x - 80 * s, y - 70 * s, x + 80 * s, y + 70 * s), 70)
        paste(img, mug(col), x, y, 0, s)
    return img
