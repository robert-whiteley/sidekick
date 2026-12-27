#!/usr/bin/env python3
"""Reads a uiautomator dump (scripts/android-emu.sh): finds what is on the emulator's screen.

  android-ui.py find <dump.xml> <regex>    centre "X Y" of the first node whose text or
                                           content-desc matches (whole, case-insensitive)
  android-ui.py field <dump.xml> <regex>   the same, a text box (EditText) before anything else
  android-ui.py id <dump.xml> <id>         centre of the enabled node with that id (a testID in the app)
  android-ui.py findlast <dump.xml> <regex> the same, the last such node, then how many there are
  android-ui.py typed <dump.xml> <regex>   what stands in a text box, unless it matches (the placeholder)
  android-ui.py has <dump.xml> <regex>     exit 0 when any node's text or desc contains a match
  android-ui.py texts <dump.xml>           every text and desc on the screen, one per line
  android-ui.py fulltexts <dump.xml>       the same without cutting long texts (an answer's whole text)
"""
import re
import sys
import xml.etree.ElementTree as ET


def nodes(path):
    try:
        root = ET.parse(path).getroot()
    except (ET.ParseError, OSError):
        return []
    return list(root.iter('node'))


def labels(n):
    return [v for v in (n.get('text') or '', n.get('content-desc') or '') if v]


def centre(n):
    m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds') or '')
    if not m:
        return None
    a, b, c, d = map(int, m.groups())
    return (a + c) // 2, (b + d) // 2


def main(argv):
    if len(argv) < 3:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    cmd, path = argv[1], argv[2]
    all_nodes = nodes(path)
    if cmd == 'fulltexts':
        for n in all_nodes:
            for v in labels(n):
                print(v.replace('\n', ' '))
        return 0
    if cmd == 'texts':
        for n in all_nodes:
            for v in labels(n):
                print(v.replace('\n', ' ')[:300])
        return 0
    if len(argv) < 4:
        return 2
    rx = re.compile(argv[3], re.I | re.S)
    if cmd == 'findlast':
        # The last match on the screen (the composer's Stop, not a Stop under an earlier answer).
        hits = [n for n in all_nodes if any(rx.fullmatch(v) for v in labels(n))]
        for n in reversed(hits):
            c = centre(n)
            if c:
                print(c[0], c[1], len(hits))
                return 0
        return 1
    if cmd == 'id':
        for n in reversed(all_nodes):
            if (n.get('resource-id') or '').split('/')[-1] == argv[3] and n.get('enabled') == 'true' and centre(n):
                print(*centre(n))
                return 0
        return 1
    if cmd in ('find', 'field'):
        # Enabled nodes first: a disabled button is skipped while an enabled match exists.
        hits = [n for n in all_nodes if any(rx.fullmatch(v) for v in labels(n))]
        hits.sort(key=lambda n: n.get('enabled') != 'true')
        # The question box before a button with the same words: the first-run hello's "What am I
        # looking at?" chip matches the box's photo placeholder, and tapping it asks that aloud.
        if cmd == 'field':
            hits.sort(key=lambda n: not (n.get('class') or '').endswith('EditText'))
        for n in hits:
            c = centre(n)
            if c:
                print(c[0], c[1])
                return 0
        return 1
    if cmd == 'typed':
        for n in all_nodes:
            if (n.get('class') or '').endswith('EditText') and n.get('text') and not rx.fullmatch(n.get('text')):
                print(n.get('text').replace('\n', ' '))
                return 0
        return 1
    if cmd == 'has':
        return 0 if any(rx.search(v) for n in all_nodes for v in labels(n)) else 1
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv))
