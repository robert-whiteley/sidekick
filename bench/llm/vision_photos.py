"""Made-up photos for the vision bench (vision.ts): a cluttered 12 MP "garden" with one white
sign in it, small (2 to 4.5 % of the photo's width, like a plant label a few steps away) or big
(35 %), and a question only the sign answers. Drawn with Pillow from a fixed seed, never
committed; no real photo is used.

    python3 -I bench/llm/vision_photos.py OUT_DIR

Writes OUT_DIR/photos/<id>.jpg and OUT_DIR/vision-cases.json: [{id, file, width, height, kind,
size, question, expect: [...], target: [x, y, w, h]}] with the sign's place as fractions.
"""

import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H = 4000, 3000
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
WORDS = ["PLUM", "MINT", "KALE", "ROSE", "SAGE", "FERN", "LEEK", "PEAR", "IRIS"]
SHAPES = ["star", "heart", "triangle", "circle", "square", "cross"]
COLOURS = {"red": (205, 30, 30), "blue": (30, 60, 200), "green": (20, 140, 40),
           "yellow": (235, 200, 20), "purple": (130, 40, 160), "orange": (240, 130, 20)}
DIRECTIONS = ["left", "right", "up", "down"]
NUMBER_WORDS = {2: "two", 3: "three", 4: "four", 5: "five", 6: "six"}


def font(size):
    try:
        return ImageFont.truetype(FONT, size)
    except OSError:
        return ImageFont.load_default()


def background(rng):
    """Grass, a fence, sky and clutter: nothing white, so the sign is the one thing to find."""
    noise = Image.effect_noise((W // 8, H // 8), 60).resize((W, H), Image.BICUBIC)
    fine = Image.effect_noise((W // 2, H // 2), 30).resize((W, H), Image.BILINEAR)
    grey = ImageChops.add(noise, fine, scale=2.0)
    img = Image.merge("RGB", (grey.point(lambda v: 30 + v * 0.35), grey.point(lambda v: 70 + v * 0.55),
                              grey.point(lambda v: 20 + v * 0.3)))
    d = ImageDraw.Draw(img)
    horizon = rng.randint(int(H * 0.18), int(H * 0.3))
    d.rectangle([0, 0, W, horizon], fill=(120, 165, 215))
    for x in range(0, W, 130):  # a fence
        d.rectangle([x, horizon - 60, x + 100, horizon + 260], fill=(120 + rng.randint(-12, 12), 84, 52))
    for _ in range(14):  # bushes and beds
        x, y, r = rng.randint(0, W), rng.randint(horizon + 200, H), rng.randint(180, 520)
        g = rng.randint(60, 130)
        d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=(rng.randint(15, 50), g, rng.randint(15, 45)))
    for _ in range(260):  # flowers
        x, y, r = rng.randint(0, W), rng.randint(horizon + 280, H), rng.randint(8, 26)
        d.ellipse([x - r, y - r, x + r, y + r], fill=rng.choice([(220, 60, 90), (240, 190, 40), (160, 70, 190), (230, 120, 40)]))
    for _ in range(5):  # pots and a shed-like box
        x, y, s = rng.randint(0, W - 500), rng.randint(horizon + 300, H - 400), rng.randint(180, 420)
        d.rectangle([x, y, x + s, y + int(s * 0.8)], fill=(rng.randint(120, 170), rng.randint(60, 90), rng.randint(40, 60)))
    return img.filter(ImageFilter.GaussianBlur(1.2))


def star(d, cx, cy, r, fill):
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.42
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    d.polygon(pts, fill=fill)


def heart(d, cx, cy, r, fill):
    pts = []
    for i in range(60):
        t = i * 2 * math.pi / 60
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * r / 17, cy - y * r / 17))
    d.polygon(pts, fill=fill)


def draw_shape(d, name, cx, cy, r, fill):
    if name == "star":
        star(d, cx, cy, r, fill)
    elif name == "heart":
        heart(d, cx, cy, r, fill)
    elif name == "triangle":
        d.polygon([(cx, cy - r), (cx - r, cy + r * 0.8), (cx + r, cy + r * 0.8)], fill=fill)
    elif name == "circle":
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)
    elif name == "square":
        d.rectangle([cx - r * 0.85, cy - r * 0.85, cx + r * 0.85, cy + r * 0.85], fill=fill)
    elif name == "cross":
        t = r * 0.3
        d.rectangle([cx - r, cy - t, cx + r, cy + t], fill=fill)
        d.rectangle([cx - t, cy - r, cx + t, cy + r], fill=fill)


def arrow(d, direction, cx, cy, r, fill):
    pts = [(-1, -0.28), (0.15, -0.28), (0.15, -0.7), (1, 0), (0.15, 0.7), (0.15, 0.28), (-1, 0.28)]
    turn = {"right": 0, "down": 90, "left": 180, "up": 270}[direction]
    a = math.radians(turn)
    d.polygon([(cx + r * (x * math.cos(a) - y * math.sin(a)), cy + r * (x * math.sin(a) + y * math.cos(a))) for x, y in pts],
              fill=fill)


def sign(img, rng, kind, frac):
    """Draws the sign; returns (question, expected answers, its box as fractions)."""
    s = int(W * frac)
    x = rng.randint(int(W * 0.08), int(W * 0.92) - s)
    y = rng.randint(int(H * 0.38), int(H * 0.9) - s)
    d = ImageDraw.Draw(img)
    d.rectangle([x + s * 0.45, y + s, x + s * 0.55, y + s * 1.6], fill=(70, 50, 35))  # its post
    d.rectangle([x, y, x + s, y + s], fill=(250, 250, 246), outline=(30, 30, 30), width=max(2, s // 40))
    cx, cy, r = x + s / 2, y + s / 2, s * 0.33
    ink = (20, 20, 20)
    if kind == "number":
        n = str(rng.randint(12, 98))
        f = font(int(s * 0.55))
        d.text((cx, cy), n, fill=ink, font=f, anchor="mm")
        q, want = "What number is written on the white sign?", [n]
    elif kind == "word":
        w = rng.choice(WORDS)
        f = font(int(s * 0.3))
        d.text((cx, cy), w, fill=ink, font=f, anchor="mm")
        q, want = "What word is written on the white sign?", [w]
    elif kind == "shape":
        name = rng.choice(SHAPES)
        draw_shape(d, name, cx, cy, r, ink)
        q, want = "What shape is drawn on the white sign?", [name] + (["plus"] if name == "cross" else [])
    elif kind == "dots":
        n = rng.randint(2, 6)
        spots = {2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, -1), (-1, 1), (1, 1)],
                 5: [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)], 6: [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1)]}[n]
        for dx, dy in spots:
            d.ellipse([cx + dx * s * 0.25 - s * 0.09, cy + dy * s * 0.25 - s * 0.09,
                       cx + dx * s * 0.25 + s * 0.09, cy + dy * s * 0.25 + s * 0.09], fill=ink)
        q, want = "How many black dots are on the white sign?", [str(n), NUMBER_WORDS[n]]
    elif kind == "colour":
        name = rng.choice(list(COLOURS))
        shape = rng.choice(["star", "triangle", "square"])
        draw_shape(d, shape, cx, cy, r, COLOURS[name])
        q, want = f"What colour is the {shape} on the white sign?", [name]
    else:
        direction = rng.choice(DIRECTIONS)
        arrow(d, direction, cx, cy, r, ink)
        q, want = "Which way does the arrow on the white sign point: left, right, up or down?", [direction]
    return q, want, [x / W, y / H, s / W, s / H]


def main():
    out = Path(sys.argv[1])
    (out / "photos").mkdir(parents=True, exist_ok=True)
    cases = []
    kinds = ["number", "word", "shape", "dots", "colour", "arrow"]
    for k, kind in enumerate(kinds):
        for j, frac in enumerate([0.02, 0.03, 0.045, 0.35]):
            rng = random.Random(1000 * k + j + 7)
            img = background(rng)
            q, want, target = sign(img, rng, kind, frac)
            cid = f"{kind}-{'big' if frac > 0.2 else f'small{j + 1}'}"
            img.save(out / "photos" / f"{cid}.jpg", quality=88)
            cases.append({"id": cid, "file": f"photos/{cid}.jpg", "width": W, "height": H, "kind": kind,
                          "size": "big" if frac > 0.2 else "small", "question": q, "expect": want, "target": target})
    json.dump(cases, open(out / "vision-cases.json", "w"), indent=1)
    print(f"{len(cases)} photos in {out / 'photos'}")


if __name__ == "__main__":
    main()
