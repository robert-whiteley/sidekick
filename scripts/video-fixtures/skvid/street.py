"""A street backdrop and a slide-in/hold/slide-out helper shared by the sign, tree and count videos."""
from functools import lru_cache

from PIL import Image, ImageDraw

from .lib import *


@lru_cache(maxsize=1)
def street_bg():
    img = vgrad(W, 520, (120, 190, 235), (205, 230, 245))
    full = Image.new('RGB', (W, H), (0, 0, 0))
    full.paste(img, (0, 0))
    d = ImageDraw.Draw(full)
    d.rectangle((0, 520, W, H), fill=(110, 112, 118))  # road
    d.rectangle((0, 520, W, 560), fill=(176, 176, 170))  # pavement
    d.line((0, 560, W, 560), fill=(120, 120, 120), width=4)
    for x in range(0, W, 200):
        d.rectangle((x + 40, 650, x + 140, 662), fill=(230, 230, 230))
    return full


def slide(t, t0, hold0, hold1, t1, width, y):
    """Centre x of something that enters from the right (t0), rests mid-screen (hold0..hold1), leaves left (t1)."""
    if t < hold0:
        return lerp(W + width / 2, W / 2, ramp(t, t0, hold0))
    if t <= hold1:
        return W / 2
    return lerp(W / 2, -width / 2, ramp(t, hold1, t1))


def wall_bg(t0x=0):
    """Building wall behind signs: brick-ish colour band."""
    img = street_bg().copy()
    d = ImageDraw.Draw(img)
    d.rectangle((0, 110, W, 520), fill=(176, 120, 96))
    for y in range(110, 520, 28):
        d.line((0, y, W, y), fill=(150, 96, 76), width=2)
    return img
