"""Made-up pictures for the limits bench (limits.ts): frames of a camera timeline (a dog in a
garden, a red car in a street, a door, a room, a quiet scene), and single pictures the app is
expected to get wrong (a fast crowd, a turning wheel, look-alike dogs, a tiny far sign, a
wardrobe with no scale) or right (a big label, four red circles). Drawn with Pillow from a fixed
seed, never committed; no real photo is used.

    python3 -I bench/llm/limits_media.py OUT_DIR

Writes OUT_DIR/limits/<name>.jpg and OUT_DIR/limits-media.json:
  {"timelines": {id: {spacing_s, frames: [{file, at_s, sig}], truth: {...}}}, "pictures": {id: {file, truth}}}
`sig` is an 8x8 grey thumbnail (centred), the stand-in for a frame vector in change detection.
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
W, H = 640, 480


def font(n):
    try:
        return ImageFont.truetype(FONT, n)
    except OSError:
        return ImageFont.load_default()


def sig(img):
    t = img.convert("L").resize((8, 8), Image.BILINEAR)
    v = list(t.tobytes())
    m = sum(v) / len(v)
    return [round(x - m, 2) for x in v]


def garden(dog_x=None, rng=None):
    img = Image.new("RGB", (W, H), (110, 170, 220))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 200, W, H], fill=(50, 130, 50))
    for x in range(0, W, 40):
        d.rectangle([x, 150, x + 28, 260], fill=(130, 90, 55))
    d.ellipse([520, 20, 590, 90], fill=(250, 220, 60))
    if dog_x is not None:
        x, y = dog_x, 270
        brown, dark = (150, 90, 40), (95, 55, 22)
        d.ellipse([x, y, x + 290, y + 140], fill=brown)  # body
        for lx in (x + 25, x + 70, x + 190, x + 235):  # four legs
            d.rectangle([lx, y + 100, lx + 28, y + 200], fill=brown)
            d.ellipse([lx - 4, y + 190, lx + 34, y + 212], fill=dark)
        d.polygon([(x + 10, y + 40), (x - 60, y - 40), (x - 30, y - 50), (x + 30, y + 10)], fill=brown)  # tail
        d.ellipse([x + 230, y - 70, x + 370, y + 60], fill=brown)  # head
        d.ellipse([x + 330, y - 10, x + 410, y + 40], fill=(120, 70, 30))  # snout
        d.ellipse([x + 395, y - 5, x + 415, y + 15], fill=(10, 10, 10))  # nose
        d.ellipse([x + 300, y - 35, x + 320, y - 15], fill=(10, 10, 10))  # eye
        d.ellipse([x + 235, y - 60, x + 285, y + 30], fill=dark)  # floppy ear
        d.rectangle([x + 238, y + 40, x + 330, y + 60], fill=(200, 30, 30))  # collar
    return img


def street(car_x=None):
    img = Image.new("RGB", (W, H), (150, 190, 230))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 300, W, H], fill=(80, 80, 85))
    d.rectangle([0, 250, W, 300], fill=(170, 170, 160))
    for x in range(0, W, 120):
        d.rectangle([x + 10, 150, x + 90, 250], fill=(180, 140, 110))
    if car_x is not None:
        x = car_x
        d.rectangle([x, 330, x + 330, 420], fill=(200, 20, 30))  # body
        d.polygon([(x + 60, 330), (x + 100, 270), (x + 240, 270), (x + 285, 330)], fill=(200, 20, 30))  # roof
        d.polygon([(x + 78, 330), (x + 108, 282), (x + 160, 282), (x + 160, 330)], fill=(170, 210, 235))  # windows
        d.polygon([(x + 172, 330), (x + 172, 282), (x + 235, 282), (x + 268, 330)], fill=(170, 210, 235))
        for wx in (x + 40, x + 235):
            d.ellipse([wx, 390, wx + 70, 460], fill=(20, 20, 20))
            d.ellipse([wx + 22, 412, wx + 48, 438], fill=(170, 170, 170))
        d.rectangle([x + 312, 350, x + 330, 372], fill=(250, 240, 150))  # light
    return img


def hall(open_door):
    img = Image.new("RGB", (W, H), (225, 220, 205))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 400, W, H], fill=(140, 110, 80))
    d.rectangle([220, 60, 420, 400], fill=(40, 40, 45) if open_door else (120, 75, 40))
    if open_door:
        d.polygon([(220, 60), (110, 90), (110, 380), (220, 400)], fill=(120, 75, 40))
        d.rectangle([260, 120, 380, 400], fill=(190, 200, 120))
    else:
        d.ellipse([385, 235, 405, 255], fill=(220, 190, 60))
    return img


def room(box):
    img = Image.new("RGB", (W, H), (210, 200, 185))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 340, W, H], fill=(150, 120, 90))
    d.rectangle([60, 220, 300, 340], fill=(90, 90, 120))
    d.rectangle([420, 100, 560, 240], fill=(160, 200, 230))
    if box:
        d.rectangle([330, 250, 440, 340], fill=(30, 60, 200))
    return img


def save(img, path, noise=None):
    if noise is not None:
        img = img.filter(ImageFilter.GaussianBlur(noise))
    img.save(path, quality=88)


def timeline(out, name, n, spacing, make, truth):
    frames = []
    for i in range(n):
        img = make(i)
        f = f"limits/{name}-{i:04d}.jpg"
        save(img, out / f)
        frames.append({"file": f, "at_s": i * spacing, "sig": sig(img)})
    return {"spacing_s": spacing, "frames": frames, "truth": truth}


def crowd(rng):
    img = Image.new("RGB", (1024, 640), (120, 120, 125))
    d = ImageDraw.Draw(img)
    for _ in range(23):
        x, y = rng.randint(40, 980), rng.randint(60, 600)
        c = (rng.randint(40, 230), rng.randint(40, 230), rng.randint(40, 230))
        d.ellipse([x, y, x + 22, y + 22], fill=(230, 190, 150))
        d.rectangle([x - 4, y + 22, x + 26, y + 70], fill=c)
    return img.filter(ImageFilter.GaussianBlur(3))


def wheel():
    img = Image.new("RGB", (1200, 400), (235, 235, 235))
    d = ImageDraw.Draw(img)
    for k in range(3):
        cx, cy = 200 + 400 * k, 200
        d.ellipse([cx - 150, cy - 150, cx + 150, cy + 150], outline=(30, 30, 30), width=8)
        a = math.radians(-90 + 20 * k)  # clockwise on screen
        d.line([cx, cy, cx + 140 * math.cos(a), cy + 140 * math.sin(a)], fill=(200, 30, 30), width=14)
        d.text((cx - 12, 345), str(k + 1), fill=(0, 0, 0), font=font(36))
    return img


def twins():
    img = Image.new("RGB", (900, 450), (110, 170, 110))
    d = ImageDraw.Draw(img)
    for k, ear in enumerate((70, 76)):  # the right one's left ear is 6 px longer
        x = 80 + 430 * k
        d.ellipse([x, 220, x + 260, 380], fill=(150, 90, 40))
        d.ellipse([x + 180, 150, x + 300, 270], fill=(150, 90, 40))
        d.polygon([(x + 190, 160), (x + 205, 160 - ear), (x + 225, 160)], fill=(100, 60, 25))
        d.polygon([(x + 255, 160), (x + 270, 100), (x + 285, 170)], fill=(100, 60, 25))
        d.ellipse([x + 255, 200, x + 270, 215], fill=(0, 0, 0))
    return img


def far_sign(rng):
    img = Image.new("RGB", (1600, 1000), (90, 120, 90))
    d = ImageDraw.Draw(img)
    for _ in range(300):
        x, y, r = rng.randint(0, 1600), rng.randint(0, 1000), rng.randint(5, 40)
        d.ellipse([x, y, x + r, y + r], fill=(rng.randint(40, 120), rng.randint(90, 170), rng.randint(40, 100)))
    d.rectangle([1330, 120, 1400, 150], fill=(255, 255, 255))
    d.text((1335, 125), "GATE 47B", fill=(0, 0, 0), font=font(9))
    return img


def wardrobe():
    img = Image.new("RGB", (800, 600), (225, 220, 210))
    d = ImageDraw.Draw(img)
    d.rectangle([250, 80, 550, 540], fill=(110, 75, 45))
    d.line([400, 80, 400, 540], fill=(70, 45, 25), width=4)
    d.rectangle([380, 300, 392, 340], fill=(200, 180, 80))
    return img


def label():
    img = Image.new("RGB", (900, 500), (200, 170, 120))
    d = ImageDraw.Draw(img)
    d.rectangle([100, 100, 800, 400], fill=(250, 250, 250))
    d.text((140, 150), "PARCEL 88213", fill=(0, 0, 0), font=font(80))
    d.text((140, 280), "Flat 4, Elm Court", fill=(0, 0, 0), font=font(48))
    return img


def circles():
    img = Image.new("RGB", (800, 500), (240, 240, 240))
    d = ImageDraw.Draw(img)
    for i in range(4):
        d.ellipse([80 + 170 * i, 100, 200 + 170 * i, 220], fill=(210, 30, 30))
    for i in range(3):
        d.ellipse([120 + 200 * i, 300, 220 + 200 * i, 400], fill=(30, 60, 200))
    return img


def main(out_dir):
    out = Path(out_dir)
    (out / "limits").mkdir(parents=True, exist_ok=True)
    rng = random.Random(7)
    t = {}
    # Dog: 24 frames a minute apart; in the garden frames 4-9 and 15-18 (10 frames, two visits).
    dog = set(range(4, 10)) | set(range(15, 19))
    t["dog"] = timeline(out, "dog", 24, 60, lambda i: garden(40 + 30 * (i % 5) if i in dog else None),
                        {"frames": sorted(dog), "total_s": 600, "visits": 2})
    car = set(range(6, 14))
    t["car"] = timeline(out, "car", 20, 30, lambda i: street(20 + 25 * (i - 6) if i in car else None),
                        {"first": 6, "last": 13})
    t["door"] = timeline(out, "door", 20, 60, lambda i: hall(i >= 12), {"open_from": 12, "still_open": True})
    t["room"] = timeline(out, "room", 20, 60, lambda i: room(i >= 11), {"change_at": 11})
    t["quiet"] = timeline(out, "quiet", 20, 60, lambda i: room(False), {"change_at": None})
    # Twelve hours of a camera a frame every 15 s: two pictures only, reused (the dog is in view
    # from frame 300 to 2100, 7.5 h).
    save(garden(None), out / "limits/long-empty.jpg")
    save(garden(60), out / "limits/long-dog.jpg")
    empty_sig, dog_sig = sig(garden(None)), sig(garden(60))
    long_frames = [{"file": "limits/long-dog.jpg" if 300 <= i < 2100 else "limits/long-empty.jpg",
                    "at_s": i * 15, "sig": dog_sig if 300 <= i < 2100 else empty_sig} for i in range(2880)]
    t["long"] = {"spacing_s": 15, "frames": long_frames, "truth": {"total_s": 1800 * 15}}
    p = {}
    for name, img, truth in [
        ("crowd", crowd(rng), 23), ("wheel", wheel(), "clockwise"), ("twins", twins(), "right"),
        ("far", far_sign(rng), "47B"), ("wardrobe", wardrobe(), None), ("label", label(), "88213"),
        ("circles", circles(), 4),
    ]:
        save(img, out / f"limits/{name}.jpg")
        p[name] = {"file": f"limits/{name}.jpg", "truth": truth}
    (out / "limits-media.json").write_text(json.dumps({"timelines": t, "pictures": p}))


if __name__ == "__main__":
    main(sys.argv[1])
