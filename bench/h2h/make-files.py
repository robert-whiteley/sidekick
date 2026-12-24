#!/usr/bin/env python3
"""The made-up test files of the head-to-head benchmark (bench/h2h/tasks.json). No real data.

    make-files.py <out dir>

Writes the cards the camera tasks point at (receipt, Wi-Fi card, warranty card, stars, French menu,
departures board) as PNG pictures, and a one-page tenancy summary as a PDF. The other files the tasks
use come from scripts/android-test-files.py (run into the same folder). The warranty card's end date is
seven days before the day it is made, so "Is this still under warranty?" is "no" on the test day.
Pictures need Pillow; without it only the PDF is written (the camera tasks then count as invalid).
"""
import datetime as dt
import os
import sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def pdf(path, lines):
    """A one-page PDF in Helvetica, written by hand (no library)."""
    text = 'BT /F1 14 Tf 60 780 Td 20 TL ' + ' '.join(
        '(' + s.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)') + ") '" for s in lines) + ' ET'
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
            f'<< /Length {len(text)} >>\nstream\n{text}\nendstream']
    body, offsets = b'%PDF-1.4\n', []
    for i, o in enumerate(objs, 1):
        offsets.append(len(body))
        body += f'{i} 0 obj\n{o}\nendobj\n'.encode('latin-1')
    xref = len(body)
    body += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n'.encode()
    body += b''.join(f'{o:010d} 00000 n \n'.encode() for o in offsets)
    body += f'trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    with open(path, 'wb') as f:
        f.write(body)


pdf(os.path.join(out, 'h2h-lease.pdf'), [
    'Tenancy summary - Flat 2, 14 Larch Road', '',
    'Tenant: the person named on the agreement', 'Rent: 950 pounds per month, due on the 1st',
    'Deposit: 1,100 pounds, held in a protection scheme',
    'Notice: the tenant must give two months notice in writing', 'Bins: collected on Thursdays'])

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    print('no Pillow: the camera cards were not made', file=sys.stderr)
    sys.exit(0)


def font(size):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def card(name, lines, size=(900, 1200), bg='white', fg='black', draw_more=None):
    im = Image.new('RGB', size, bg)
    d = ImageDraw.Draw(im)
    y = 60
    for text, s in lines:
        d.text((60, y), text, fill=fg, font=font(s))
        y += int(s * 1.6)
    if draw_more:
        draw_more(d)
    im.save(os.path.join(out, name))


card('h2h-receipt.png', [('CORNER CAFE', 64), ('12 Mill Lane', 36), ('', 30), ('Flat white      3.40', 48),
                         ('Croissant       2.80', 48), ('', 30), ('TOTAL           6.20', 56), ('Card payment - thank you', 36)])
# For scripts/emu-rows: with a date, so the same receipt sent again can be known.
card('rows-receipt.png', [('CORNER CAFE', 64), ('12 Mill Lane', 36), ('14 December 2026', 44), ('', 30), ('Flat white      3.40', 48),
                          ('Croissant       2.80', 48), ('', 30), ('TOTAL           6.20', 56), ('Card payment - thank you', 36)])
card('h2h-wifi.png', [('Guest Wi-Fi', 72), ('', 30), ('Network: Harbour-Guest', 52), ('Password: kelp-7731', 52)],
     size=(1200, 700))
end = dt.date.today() - dt.timedelta(days=7)
card('h2h-warranty.png', [('WARRANTY CARD', 64), ('Kettle model KT-200', 44), ('', 30),
                          (f'Warranty valid until {end.day} {end.strftime("%B %Y")}', 44), ('Keep this card with your receipt', 34)],
     size=(1300, 700))


def stars(d):
    import math
    for i, (cx, cy) in enumerate([(200, 300), (500, 250), (750, 420), (300, 650), (620, 750)]):
        pts = []
        for k in range(10):
            r = 90 if k % 2 == 0 else 38
            a = math.pi / 2 + k * math.pi / 5
            pts.append((cx + r * math.cos(a), cy - r * math.sin(a)))
        d.polygon(pts, fill='gold', outline='black')


card('h2h-stars.png', [], size=(900, 900), draw_more=stars)
card('h2h-menu.png', [('Café du Marché', 64), ('', 30), ("Soupe à l'oignon      7,50 €", 46),
                      ('Croque-monsieur       9,00 €', 46), ('Salade niçoise       11,00 €', 46), ('Tarte Tatin           6,50 €', 46)],
     size=(1100, 900))
card('h2h-departures.png', [('DEPARTURES', 70), ('', 20), ('14:52  Bristol Temple Meads   Plat 4', 44),
                            ('15:05  Cardiff Central        Plat 7', 44), ('15:20  London Paddington      Plat 2', 44)],
     size=(1300, 700), bg='#101820', fg='#FFC72C')
print('h2h files written to', out)
