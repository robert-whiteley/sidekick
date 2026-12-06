"""SK-KEYS-01: a walk through a house. The keys are put in the fruit bowl in the kitchen, taken out
later and left on the study desk; sunglasses and a remote are left on the sofa. No text anywhere:
the places are told apart by what is in them. Ground truth: truth/SK-KEYS-01.json."""
import math
from functools import lru_cache

from PIL import Image, ImageDraw

from .lib import *

ID = 'SK-KEYS-01'
# (room, from, to): where the camera is
ROOMS = [('hall', 0, 18), ('kitchen', 22, 40), ('living', 44, 70), ('study', 74, 84), ('kitchen', 88, 100), ('study', 104, 120)]
MOVES = [('hall', 'kitchen', 18, 22), ('kitchen', 'living', 40, 44), ('living', 'study', 70, 74), ('study', 'kitchen', 84, 88), ('kitchen', 'study', 100, 104)]
BOWL = (760, 440)
DESK_KEYS = (700, 428)
SOFA_GLASSES = (520, 452)
SOFA_REMOTE = (860, 440)


@lru_cache(maxsize=None)
def room_bg(name):
    img = Image.new('RGB', (W, H), (225, 220, 205))
    d = ImageDraw.Draw(img)
    if name == 'hall':
        d.rectangle((0, 0, W, 560), fill=(222, 212, 192))
        d.rectangle((0, 560, W, H), fill=(140, 104, 76))
        d.rectangle((0, 548, W, 566), fill=(240, 236, 226))
        d.rectangle((60, 90, 330, 560), fill=(104, 70, 44), outline=(70, 46, 28), width=6)  # front door
        d.rectangle((100, 130, 290, 300), fill=(172, 206, 226), outline=(70, 46, 28), width=4)
        d.ellipse((276, 360, 300, 384), fill=(212, 175, 55))
        for x in (700, 840, 980):  # hooks with coats
            d.line((x, 150, x, 175), fill=(90, 90, 90), width=6)
        d.polygon([(660, 175), (780, 175), (800, 470), (640, 470)], fill=(70, 100, 130), outline=(40, 60, 80))
        d.polygon([(800, 175), (900, 175), (920, 520), (790, 520)], fill=(130, 60, 60), outline=(80, 30, 30))
        d.rounded_rectangle((1040, 130, 1200, 360), radius=8, fill=(200, 215, 225), outline=(120, 90, 60), width=8)  # mirror
        d.rectangle((640, 590, 1200, 640), fill=(90, 70, 55))  # shoe rack
        for x in (680, 800, 920, 1040):
            d.ellipse((x, 560, x + 90, 596), fill=(50, 50, 60))
    elif name == 'kitchen':
        d.rectangle((0, 0, W, 520), fill=(232, 236, 220))
        for x in range(0, W, 80):
            for y in range(120, 400, 80):
                d.rectangle((x, y, x + 78, y + 78), outline=(180, 200, 220), width=2)  # tiles
        d.rectangle((0, 520, W, H), fill=(150, 120, 90))
        d.rectangle((90, 470, 1000, 500), fill=(190, 190, 196))  # counter top
        d.rectangle((90, 500, 1000, 640), fill=(96, 96, 108), outline=(70, 70, 80), width=3)
        for x in (250, 500, 750):
            d.rectangle((x, 515, x + 200, 625), outline=(74, 74, 86), width=3)
            d.ellipse((x + 90, 560, x + 110, 580), fill=(180, 180, 190))
        d.rectangle((1040, 90, 1250, 650), fill=(246, 246, 248), outline=(180, 180, 188), width=5)  # fridge
        d.line((1040, 330, 1250, 330), fill=(180, 180, 188), width=5)
        d.rectangle((1060, 210, 1072, 290), fill=(150, 150, 160))
        d.rectangle((300, 130, 620, 340), fill=(160, 200, 230), outline=(240, 240, 240), width=10)  # window
        d.line((460, 130, 460, 340), fill=(240, 240, 240), width=6)
        # kettle
        d.polygon([(240, 470), (330, 470), (320, 380), (250, 380)], fill=(196, 200, 206), outline=(110, 110, 120))
        d.rectangle((250, 366, 320, 380), fill=(60, 60, 70))
        d.arc((315, 390, 365, 450), -90, 90, fill=(60, 60, 70), width=7)
        # fruit bowl (back half; the front is drawn over the contents)
        d.ellipse((BOWL[0] - 130, BOWL[1] - 40, BOWL[0] + 130, BOWL[1] + 40), fill=(120, 70, 40), outline=(80, 46, 26), width=4)
    elif name == 'living':
        d.rectangle((0, 0, W, 560), fill=(204, 218, 232))
        d.rectangle((0, 560, W, H), fill=(120, 96, 78))
        d.rectangle((60, 380, 260, 560), fill=(70, 60, 50))  # tv stand
        d.rectangle((70, 220, 250, 380), fill=(24, 26, 32), outline=(60, 60, 66), width=6)  # tv
        d.rounded_rectangle((300, 380, 920, 600), radius=34, fill=(124, 58, 60), outline=(84, 36, 38), width=5)  # sofa
        d.rounded_rectangle((280, 330, 940, 440), radius=30, fill=(138, 68, 70), outline=(84, 36, 38), width=5)  # back
        d.rounded_rectangle((290, 400, 360, 590), radius=24, fill=(110, 50, 52), outline=(84, 36, 38), width=4)  # arm l
        d.rounded_rectangle((860, 400, 930, 590), radius=24, fill=(110, 50, 52), outline=(84, 36, 38), width=4)  # arm r
        d.rectangle((380, 420, 840, 540), fill=(150, 76, 78))
        d.ellipse((1020, 380, 1180, 470), fill=(70, 150, 70))  # plant
        d.polygon([(1040, 470), (1160, 470), (1140, 600), (1060, 600)], fill=(190, 100, 60))
        d.line((1100, 300, 1100, 470), fill=(90, 70, 50), width=8)  # lamp
        d.polygon([(1050, 240), (1150, 240), (1130, 310), (1070, 310)], fill=(250, 235, 170), outline=(180, 160, 90))
    elif name == 'study':
        d.rectangle((0, 0, W, 580), fill=(212, 202, 190))
        d.rectangle((0, 580, W, H), fill=(132, 100, 72))
        d.rectangle((80, 70, 420, 560), fill=(110, 76, 48), outline=(70, 48, 30), width=6)  # bookshelf
        cols = [(180, 50, 50), (50, 90, 160), (60, 140, 80), (220, 180, 50), (120, 60, 140), (230, 230, 220)]
        for r in range(4):
            y = 90 + r * 118
            d.rectangle((92, y + 100, 408, y + 108), fill=(80, 54, 34))
            x = 98
            for i in range(9):
                w = 22 + (i * 7) % 14
                d.rectangle((x, y + 100 - 80 - (i % 3) * 6, x + w, y + 100), fill=cols[(i + r) % 6], outline=(40, 40, 40))
                x += w + 4
        d.rectangle((480, 460, 1110, 496), fill=(150, 104, 66), outline=(100, 70, 44), width=4)  # desk top
        d.rectangle((500, 496, 530, 640), fill=(120, 84, 54))
        d.rectangle((1060, 496, 1090, 640), fill=(120, 84, 54))
        # laptop
        d.polygon([(560, 460), (680, 460), (690, 340), (570, 340)], fill=(60, 64, 72), outline=(30, 32, 38))
        d.polygon([(574, 452), (676, 452), (684, 350), (580, 350)], fill=(140, 190, 235))
        d.rectangle((540, 460, 700, 470), fill=(190, 192, 198))
        # desk lamp
        d.line((980, 460, 1010, 330), fill=(60, 60, 60), width=8)
        d.polygon([(950, 300), (1060, 300), (1030, 340), (970, 340)], fill=(220, 90, 50))
        d.ellipse((900, 400, 1040, 460), fill=(235, 225, 190))  # notebook
    return img


@lru_cache(maxsize=1)
def sunglasses():
    def f(d):
        d.ellipse((0, 8, 56, 60), fill=(20, 20, 24), outline=(0, 0, 0), width=3)
        d.ellipse((72, 8, 128, 60), fill=(20, 20, 24), outline=(0, 0, 0), width=3)
        d.line((56, 24, 72, 24), fill=(0, 0, 0), width=5)
        d.line((0, 20, -10, 14), fill=(0, 0, 0), width=4)
        d.line((128, 20, 138, 14), fill=(0, 0, 0), width=4)
        d.ellipse((8, 14, 24, 26), fill=(90, 100, 120))
        d.ellipse((80, 14, 96, 26), fill=(90, 100, 120))
    return sprite(140, 70, f)


@lru_cache(maxsize=1)
def remote():
    def f(d):
        d.rounded_rectangle((0, 0, 150, 46), radius=14, fill=(34, 34, 38), outline=(10, 10, 12), width=3)
        d.ellipse((14, 12, 34, 32), fill=(200, 40, 40))
        for i in range(6):
            d.rectangle((52 + i * 16, 14, 62 + i * 16, 30), fill=(120, 120, 130))
    return sprite(150, 46, f)


@lru_cache(maxsize=1)
def bowl_fruit():
    def f(d):
        d.ellipse((30, 30, 90, 90), fill=(200, 40, 40), outline=(120, 20, 20), width=3)
        d.ellipse((90, 20, 150, 80), fill=(230, 140, 30), outline=(160, 90, 10), width=3)
        d.ellipse((170, 36, 230, 96), fill=(200, 40, 40), outline=(120, 20, 20), width=3)
        d.polygon([(60, 70), (230, 60), (240, 90), (70, 100)], fill=(240, 210, 60), outline=(170, 140, 30))
        d.ellipse((120, 54, 170, 104), fill=(120, 180, 60), outline=(70, 120, 30), width=3)
    return sprite(260, 110, f)


def bowl_front(img):
    d = ImageDraw.Draw(img)
    d.pieslice((BOWL[0] - 130, BOWL[1] - 40, BOWL[0] + 130, BOWL[1] + 40), 0, 180, fill=(140, 84, 50), outline=(80, 46, 26), width=4)


def keys_at_t(room, t):
    """Where the keys are in the room's picture: (x, y, angle, held by a hand) or None."""
    if room == 'hall':
        return (900, 520, 15, True)
    if room == 'kitchen':
        if t < 26:
            return None
        if t < 30:
            k = ramp(t, 26, 30)
            return (lerp(900, BOWL[0], k), lerp(560, BOWL[1] - 26, k), lerp(15, 4, k), True)
        if t < 31.5:
            return (BOWL[0], BOWL[1] - 26, 4, True)
        if t < 92:
            return (BOWL[0], BOWL[1] - 20, 4, False)  # resting in the bowl
        if t < 93.2:
            return (BOWL[0], BOWL[1] - 26, 4, True)
        if t < 96:
            k = ramp(t, 93.2, 96)
            return (lerp(BOWL[0], 900, k), lerp(BOWL[1] - 26, 700, k), 15, True)
        return None
    if room == 'study' and t >= 104:
        if t < 108:
            k = ramp(t, 104.5, 107.5)
            return (lerp(900, DESK_KEYS[0], k), lerp(700, DESK_KEYS[1], k), lerp(15, -10, k), True)
        if t < 109.2:
            return (DESK_KEYS[0], DESK_KEYS[1], -10, True)
        return (DESK_KEYS[0], DESK_KEYS[1], -10, False)
    return None


def room_frame(room, t):
    img = room_bg(room).copy()
    if room == 'kitchen':
        k = keys_at_t('kitchen', t)
        paste(img, bowl_fruit(), BOWL[0], BOWL[1] - 6)
        resting = k is not None and not k[3]
        if resting:
            draw_keys(img, k[0], k[1], k[2], 0.9)
        bowl_front(img)
        if k is not None and k[3]:
            draw_hand(img, k[0] + 24, k[1] + 70, 0, 1.0)
            draw_keys(img, k[0], k[1], k[2], 0.9)
        return img
    if room == 'living':
        # sunglasses placed at 52 (a hand from below), the remote at 60
        for spr, pos, at, rot, sc in ((sunglasses(), SOFA_GLASSES, 52, -8, 1.2), (remote(), SOFA_REMOTE, 60, 12, 1.0)):
            if t < at - 3:
                continue
            if t < at:
                k = ramp(t, at - 3, at)
                x, y = lerp(pos[0] + 100, pos[0], k), lerp(880, pos[1], k)
                paste(img, spr, x, y, rot, sc)
                draw_hand(img, x + 10, y + 90, 0, 0.9)
            else:
                paste(img, spr, pos[0], pos[1], rot, sc)
                if t < at + 2.5:
                    k = ramp(t, at + 1, at + 2.5)
                    draw_hand(img, pos[0] + 10 + 120 * k, pos[1] + 90 + 300 * k, 0, 0.9)
        return img
    k = keys_at_t(room, t)
    if k:
        if k[3]:
            draw_hand(img, k[0] + 24, k[1] + 70, 0, 1.0)
        draw_keys(img, k[0], k[1], k[2], 0.9)
    return img


def which_room(t):
    for room, a, b in ROOMS:
        if a <= t < b:
            return room, None
    for a_room, b_room, a, b in MOVES:
        if a <= t < b:
            return (a_room, b_room), ramp(t, a, b)
    return ROOMS[-1][0], None


def draw(t):
    room, k = which_room(t)
    sway = int(6 * math.sin(t * 1.7))
    if k is None:
        img = room_frame(room, t)
        shift = Image.new('RGB', (W, H))
        shift.paste(img, (sway, 0))
        return shift
    a, b = room
    # last/next time inside the destination room's own timeline
    ta = t
    tb = t
    ia, ib = room_frame(a, ta), room_frame(b, tb)
    out = Image.new('RGB', (W, H))
    off = int(k * W)
    out.paste(ia, (-off + sway, 0))
    out.paste(ib, (W - off + sway, 0))
    return out
