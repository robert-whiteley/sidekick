"""SK-SIGNS-01: eight signs of made-up organisations. Text and times come from truth/SK-SIGNS-01.json."""
from functools import lru_cache

from PIL import Image, ImageDraw

from .lib import *
from .street import slide, street_bg

ID = 'SK-SIGNS-01'
TRUTH = load_truth(ID)
SIGNS = [e for e in TRUTH['events'] if e['kind'] == 'sign']


def fit(d, s, size, maxw, bold=True):
    while size > 12 and d.textlength(s, font=font(size, bold)) > maxw:
        size -= 2
    return font(size, bold)


def board(ev):
    w, h = 940, 330
    spr = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)
    bg, fg = tuple(ev['bg']), tuple(ev['fg'])
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=26, fill=bg, outline=(30, 30, 30), width=8)
    d.rounded_rectangle((14, 14, w - 15, h - 15), radius=18, outline=fg, width=3)
    t1, t2, t3 = ev['text']
    d.text((w / 2, 100), t1, font=fit(d, t1, 62, w - 70), fill=fg, anchor='mm')
    d.text((w / 2, 190), t2, font=fit(d, t2, 40, w - 80, False), fill=fg, anchor='mm')
    d.text((w / 2, 255), t3, font=fit(d, t3, 36, w - 80, False), fill=fg, anchor='mm')
    return spr


def small(ev):
    """A small notice on a big building: the closer-look case."""
    w, h = 1280, 520
    spr = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)
    d.rectangle((0, 0, w, h), fill=(150, 150, 158))
    for x in range(60, w, 150):
        for y in range(40, 360, 130):
            d.rectangle((x, y, x + 90, y + 90), fill=(90, 120, 150), outline=(220, 220, 220), width=4)
    d.rectangle((560, 300, 720, 520), fill=(80, 60, 50))
    bg, fg = tuple(ev['bg']), tuple(ev['fg'])
    d.rectangle((860, 320, 1130, 440), fill=bg, outline=(30, 30, 30), width=3)
    t1, t2, t3 = ev['text']
    d.text((995, 350), t1, font=font(24, True), fill=fg, anchor='mm')
    d.text((995, 384), t2, font=font(19, False), fill=fg, anchor='mm')
    d.text((995, 414), t3, font=font(16, False), fill=(60, 60, 60), anchor='mm')
    return spr


def road(ev):
    w, h = 900, 400
    spr = Image.new('RGBA', (w, h + 200), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)
    d.rectangle((w // 2 - 12, h - 10, w // 2 + 12, h + 200), fill=(110, 110, 110))
    bg, fg = tuple(ev['bg']), tuple(ev['fg'])
    d.rounded_rectangle((0, 0, w - 1, h - 20), radius=24, fill=bg, outline=(255, 255, 255), width=8)
    a, b, c = ev['text']
    d.text((w / 2, 80), a, font=font(76, True), fill=fg, anchor='mm')
    d.line((60, 130, w - 60, 130), fill=fg, width=4)
    d.text((70, 215), b, font=font(62, True), fill=fg, anchor='lm')
    d.text((70, 305), c, font=font(62, True), fill=fg, anchor='lm')
    d.polygon([(w - 140, 205), (w - 70, 215), (w - 140, 225)], fill=fg)
    d.polygon([(w - 140, 295), (w - 70, 305), (w - 140, 315)], fill=fg)
    return spr


def van(ev):
    w, h = 1000, 520
    spr = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(spr)
    d.rounded_rectangle((20, 40, 760, 400), radius=24, fill=(245, 245, 245), outline=(70, 70, 70), width=6)  # box
    d.polygon([(760, 130), (900, 130), (975, 260), (975, 400), (760, 400)], fill=(235, 235, 235), outline=(70, 70, 70))  # cab
    d.polygon([(790, 150), (890, 150), (940, 250), (790, 250)], fill=(130, 170, 200))
    for cx in (200, 800):
        d.ellipse((cx - 70, 350, cx + 70, 490), fill=(30, 30, 30))
        d.ellipse((cx - 30, 390, cx + 30, 450), fill=(170, 170, 170))
    a, b, plate = ev['text']
    fg = tuple(ev['fg'])
    d.text((390, 130), a, font=font(54, True), fill=fg, anchor='mm')
    d.text((390, 215), b, font=font(44, True), fill=fg, anchor='mm')
    d.rectangle((790, 410, 975, 460), fill=(250, 210, 40), outline=(20, 20, 20), width=3)  # plate
    d.text((882, 435), plate, font=font(30, True), fill=(10, 10, 10), anchor='mm')
    return spr


MAKERS = {'board': board, 'small': small, 'road': road, 'van': van}


@lru_cache(maxsize=None)
def sprite_for(i):
    return MAKERS[SIGNS[i]['style']](SIGNS[i])


def draw(t):
    img = street_bg().copy()
    d = ImageDraw.Draw(img)
    # far houses drift slowly
    off = int(t * 18) % 400
    for k in range(-1, 5):
        x = k * 400 - off
        d.rectangle((x, 250, x + 340, 520), fill=(196, 176, 150), outline=(150, 130, 110), width=3)
        d.rectangle((x + 40, 300, x + 120, 380), fill=(140, 180, 210))
        d.rectangle((x + 200, 300, x + 280, 380), fill=(140, 180, 210))
        d.polygon([(x - 10, 250), (x + 170, 190), (x + 350, 250)], fill=(150, 80, 70))
    for i, ev in enumerate(SIGNS):
        if not between(t, ev['t0'] - 0.01, ev['t1'] + 0.01):
            continue
        spr = sprite_for(i)
        if ev['style'] == 'board':
            x = slide(t, ev['t0'], ev['hold0'], ev['hold1'], ev['t1'], spr.width, 0)
            d.rectangle((x - 20, 440, x + 20, 560), fill=(90, 90, 96))  # post
            img.paste(spr, (int(x - spr.width / 2), 120), spr)
        elif ev['style'] == 'small':
            x = slide(t, ev['t0'], ev['hold0'], ev['hold1'], ev['t1'], spr.width, 0)
            img.paste(spr, (int(x - spr.width / 2), 100), spr)
        elif ev['style'] == 'road':
            x = slide(t, ev['t0'], ev['hold0'], ev['hold1'], ev['t1'], spr.width, 0)
            img.paste(spr, (int(x - spr.width / 2), 140), spr)
        else:
            x = slide(t, ev['t0'], ev['hold0'], ev['hold1'], ev['t1'], spr.width, 0)
            img.paste(spr, (int(x - spr.width / 2), 190), spr)
    return img
