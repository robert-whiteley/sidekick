"""Made-up pictures for the expectations bench (expect.ts), drawn with Pillow: nothing real, nothing
to license. Run after twophotos_photos.py (skyline, house, coats):

    python3 -I bench/llm/expect_photos.py OUT_DIR

Writes OUT_DIR/photos/{room,receipt,sign,chat,street}.jpg:
  room     a bare living room: a grey sofa, a wooden table, a floor lamp; no decorations, no pictures
           on the walls, no plants, no cushions (the owner's "there are no decorations" correction)
  receipt  a till receipt: a cafe, three items, TOTAL 23.40, dated 12 Nov 2026
  sign     a French bakery sign: "Boulangerie", "ouvert du mardi au dimanche, 7h-19h"
  chat     a screenshot of a messages app: Dan, "Dinner at Luigi's on Friday, 7:30?"
  street   a street scene with a bus stop and a sign "Route 42 to Harbour Road"
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(size, bold=False):
    try:
        return ImageFont.truetype(BOLD if bold else FONT, size)
    except OSError:
        return ImageFont.load_default()


def room():
    img = Image.new("RGB", (1024, 768), (232, 226, 214))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 520, 1024, 768], fill=(150, 120, 90))  # wooden floor
    d.rectangle([220, 360, 640, 540], fill=(120, 124, 132))  # sofa seat
    d.rectangle([220, 300, 640, 380], fill=(110, 114, 122))  # sofa back
    d.rectangle([200, 340, 240, 540], fill=(105, 108, 116))
    d.rectangle([620, 340, 660, 540], fill=(105, 108, 116))
    d.rectangle([720, 470, 940, 500], fill=(110, 75, 40))  # table top
    d.rectangle([735, 500, 750, 600], fill=(95, 62, 32))
    d.rectangle([910, 500, 925, 600], fill=(95, 62, 32))
    d.rectangle([90, 200, 100, 540], fill=(60, 60, 60))  # floor lamp
    d.polygon([(50, 200), (140, 200), (120, 130), (70, 130)], fill=(245, 235, 190))
    return img


def receipt():
    img = Image.new("RGB", (700, 900), (250, 250, 246))
    d = ImageDraw.Draw(img)
    f, b = font(34), font(40, True)
    y = 50
    for text, ft in (("GREEN BEAN CAFE", b), ("14 Mill Lane", f), ("12 Nov 2026  13:42", f)):
        d.text((60, y), text, fill=(20, 20, 20), font=ft)
        y += 62
    y += 20
    for left, right in (("Flat white", "3.60"), ("Club sandwich", "9.80"), ("Soup of the day", "10.00")):
        d.text((60, y), left, fill=(20, 20, 20), font=f)
        d.text((520, y), right, fill=(20, 20, 20), font=f)
        y += 56
    d.line([(60, y + 10), (640, y + 10)], fill=(20, 20, 20), width=3)
    d.text((60, y + 30), "TOTAL", fill=(20, 20, 20), font=b)
    d.text((470, y + 30), "23.40", fill=(20, 20, 20), font=b)
    d.text((60, y + 120), "Thank you!", fill=(20, 20, 20), font=f)
    return img


def sign():
    img = Image.new("RGB", (1024, 768), (140, 90, 60))
    d = ImageDraw.Draw(img)
    d.rectangle([120, 200, 904, 560], fill=(245, 235, 205), outline=(60, 35, 20), width=10)
    d.text((512, 320), "Boulangerie", fill=(120, 40, 30), font=font(110, True), anchor="mm")
    d.text((512, 460), "ouvert du mardi au dimanche, 7h-19h", fill=(40, 30, 20), font=font(40), anchor="mm")
    return img


def chat():
    img = Image.new("RGB", (540, 1080), (245, 245, 247))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 540, 110], fill=(30, 110, 200))
    d.text((30, 38), "Dan", fill=(255, 255, 255), font=font(40, True))
    d.rounded_rectangle([30, 160, 460, 290], radius=26, fill=(225, 228, 235))
    d.text((50, 180), "Dinner at Luigi's on", fill=(20, 20, 20), font=font(30))
    d.text((50, 225), "Friday, 7:30?", fill=(20, 20, 20), font=font(30))
    d.rounded_rectangle([200, 340, 510, 420], radius=26, fill=(60, 140, 230))
    d.text((225, 362), "Sounds good", fill=(255, 255, 255), font=font(30))
    return img


def street():
    img = Image.new("RGB", (1024, 768), (160, 200, 235))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 520, 1024, 768], fill=(80, 80, 85))
    d.rectangle([0, 500, 1024, 530], fill=(170, 170, 170))
    d.rectangle([560, 180, 580, 520], fill=(90, 90, 95))  # pole
    d.rectangle([440, 170, 700, 290], fill=(30, 110, 60), outline=(255, 255, 255), width=5)
    d.text((570, 205), "Route 42", fill=(255, 255, 255), font=font(44, True), anchor="mm")
    d.text((570, 258), "to Harbour Road", fill=(255, 255, 255), font=font(26), anchor="mm")
    d.rectangle([140, 300, 360, 520], outline=(60, 60, 60), width=6)  # shelter
    d.rectangle([140, 300, 360, 330], fill=(60, 60, 60))
    return img


def main():
    out = Path(sys.argv[1]) / "photos"
    out.mkdir(parents=True, exist_ok=True)
    for name, make in (("room", room), ("receipt", receipt), ("sign", sign), ("chat", chat), ("street", street)):
        make().save(out / f"{name}.jpg", quality=90)


main()
