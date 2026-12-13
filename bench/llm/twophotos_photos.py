"""Made-up photos for the two-photos bench (twophotos.ts): a city skyline at dusk, a red brick
house, and a door with four coats (blue, green, yellow, grey; no red). Drawn with Pillow, no real
photo is used, nothing to license.

    python3 -I bench/llm/twophotos_photos.py OUT_DIR

Writes OUT_DIR/photos/{skyline,house,coats,street_de,field}.jpg (street_de: where-is-this with
German signs; field: nothing to tell where).
"""

import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1024, 768


def skyline():
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):  # dusk: deep purple at the top, orange at the horizon
        t = y / (H * 0.72)
        t = min(t, 1.0)
        d.line([(0, y), (W, y)], fill=(int(60 + 190 * t), int(40 + 110 * t), int(110 - 30 * t)))
    d.ellipse([700, 380, 820, 500], fill=(255, 220, 140))  # low sun
    rng = random.Random(7)
    base = int(H * 0.72)
    x = 0
    while x < W:  # towers
        w, h = rng.randint(50, 110), rng.randint(120, 380)
        d.rectangle([x, base - h, x + w, base], fill=(22, 24, 38))
        for wy in range(base - h + 14, base - 10, 26):
            for wx in range(x + 8, x + w - 10, 20):
                if rng.random() < 0.55:
                    d.rectangle([wx, wy, wx + 8, wy + 12], fill=(255, 210, 90))
        x += w + rng.randint(0, 10)
    d.polygon([(480, base), (520, base), (512, 120), (488, 120)], fill=(30, 32, 50))  # a spire
    d.polygon([(488, 120), (512, 120), (500, 60)], fill=(30, 32, 50))
    for y in range(base, H):  # the river, reflecting the sky
        t = (y - base) / (H - base)
        d.line([(0, y), (W, y)], fill=(int(120 - 70 * t), int(80 - 40 * t), int(100 - 30 * t)))
    for _ in range(90):
        rx, ry = rng.randint(0, W), rng.randint(base + 5, H)
        d.line([(rx, ry), (rx + rng.randint(20, 70), ry)], fill=(255, 190, 110), width=2)
    return img


def house():
    img = Image.new("RGB", (W, H), (135, 190, 235))
    d = ImageDraw.Draw(img)
    d.ellipse([60, 50, 150, 140], fill=(255, 240, 150))
    d.rectangle([0, 560, W, H], fill=(70, 150, 60))  # lawn
    d.rectangle([240, 300, 780, 580], fill=(165, 60, 45))  # red brick
    for y in range(300, 580, 22):
        d.line([(240, y), (780, y)], fill=(120, 40, 30), width=2)
    d.polygon([(210, 300), (810, 300), (510, 150)], fill=(75, 75, 85))  # roof
    d.rectangle([450, 400, 570, 580], fill=(30, 70, 160))  # blue door
    d.ellipse([548, 495, 560, 507], fill=(240, 200, 60))
    for wx in (290, 640):
        d.rectangle([wx, 360, wx + 100, 470], fill=(250, 250, 250))
        d.rectangle([wx + 8, 368, wx + 92, 462], fill=(150, 200, 235))
        d.line([(wx + 50, 368), (wx + 50, 462)], fill=(250, 250, 250), width=4)
    d.rectangle([420, 580, 600, 600], fill=(190, 190, 190))  # step
    d.rectangle([860, 380, 880, 600], fill=(100, 70, 40))  # a tree
    d.ellipse([800, 270, 940, 420], fill=(40, 120, 50))
    return img


def coats():
    img = Image.new("RGB", (W, H), (225, 225, 220))
    d = ImageDraw.Draw(img)
    d.rectangle([180, 0, 844, H], fill=(245, 245, 240))  # a white door
    d.rectangle([180, 0, 844, H], outline=(200, 200, 195), width=6)
    d.rectangle([230, 60, 794, 300], outline=(215, 215, 210), width=5)
    d.rectangle([230, 340, 794, 700], outline=(215, 215, 210), width=5)
    for cx, col in ((300, (40, 80, 190)), (470, (40, 150, 70)), (640, (240, 200, 30)), (770, (120, 120, 125))):
        d.ellipse([cx - 7, 118, cx + 7, 132], fill=(60, 60, 60))  # the hook
        d.polygon([(cx - 70, 190), (cx + 70, 190), (cx + 85, 600), (cx - 85, 600)], fill=col)  # a coat
        d.polygon([(cx - 30, 135), (cx + 30, 135), (cx + 70, 190), (cx - 70, 190)], fill=col)
        d.line([(cx, 190), (cx, 600)], fill=(0, 0, 0), width=3)
    return img.filter(ImageFilter.GaussianBlur(0.8))


FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def _font(size):
    try:
        return ImageFont.truetype(FONT, size)
    except OSError:
        return ImageFont.load_default()


def street_de():
    """A street with German signs (a street name, a stop, a bakery) and a tram: where-is-this
    with clues. Drawn, so there is nothing to license; a real photo may be dropped in its place."""
    img = Image.new("RGB", (W, H), (150, 190, 225))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 520, W, H], fill=(95, 95, 100))  # road
    d.line([(0, 600), (W, 600)], fill=(230, 230, 230), width=4)
    rng = random.Random(3)
    for i, col in enumerate([(205, 170, 120), (180, 120, 100), (225, 205, 160), (150, 130, 120)]):
        x0 = i * 256
        d.rectangle([x0, 160, x0 + 250, 520], fill=col)  # half-timbered fronts
        d.polygon([(x0 - 6, 160), (x0 + 256, 160), (x0 + 125, 70)], fill=(120, 60, 50))
        for wy in (200, 330):
            for wx in (x0 + 24, x0 + 150):
                d.rectangle([wx, wy, wx + 70, wy + 90], fill=(70, 90, 120))
        for k in range(5):
            y = 170 + rng.randint(0, 340)
            d.line([(x0, y), (x0 + 250, y)], fill=(90, 60, 40), width=3)
    d.rectangle([30, 420, 270, 470], fill=(250, 250, 250))  # street sign
    d.text((40, 428), "Königstraße", fill=(20, 40, 120), font=_font(32))
    d.rectangle([300, 400, 480, 440], fill=(250, 220, 40))  # tram stop
    d.text((308, 404), "Haltestelle", fill=(30, 30, 30), font=_font(26))
    d.rectangle([530, 250, 740, 300], fill=(120, 40, 40))  # shop sign
    d.text((545, 258), "Bäckerei Schmidt", fill=(250, 240, 220), font=_font(24))
    d.rectangle([760, 430, 1000, 520], fill=(210, 30, 40))  # a tram
    d.rectangle([775, 445, 985, 480], fill=(190, 220, 240))
    return img


def field():
    """A green field and a grey sky: no sign, no building, nothing to tell where it is."""
    img = Image.new("RGB", (W, H), (170, 175, 180))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 420, W, H], fill=(85, 140, 70))
    rng = random.Random(5)
    for _ in range(400):
        x, y = rng.randint(0, W), rng.randint(430, H)
        d.line([(x, y), (x + rng.randint(-3, 3), y - rng.randint(6, 18))], fill=(60, 120, 50), width=2)
    return img.filter(ImageFilter.GaussianBlur(1.0))


def main():
    out = Path(sys.argv[1]) / "photos"
    out.mkdir(parents=True, exist_ok=True)
    for name, make in (("skyline", skyline), ("house", house), ("coats", coats), ("street_de", street_de), ("field", field)):
        make().save(out / f"{name}.jpg", quality=90)


main()
