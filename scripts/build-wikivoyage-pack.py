#!/usr/bin/env python3
"""Builds the offline travel-guide pack: English Wikivoyage (destination guides, travel topics and
phrasebooks) as plain text, in one SQLite file with a full-text index, which the app downloads on
request and searches on the phone (src/engine/knowledge-packs.ts). The tables are those of the
Wikipedia pack (article, find, about), so the app reads both the same way.

  python3 scripts/build-wikivoyage-pack.py <pages-articles.xml[.bz2]> <out.sqlite> [snapshot] [--max-chars N]

Input: Wikivoyage's own dump (https://dumps.wikimedia.org/enwikivoyage/latest/, the file
enwikivoyage-latest-pages-articles.xml.bz2), read by a small wikitext reader of our own (no
third-party extractor, no Kiwix/ZIM code). Per article the guide's own sections are kept in the
order a traveller needs them (the opening, Understand, Get in, Get around, See, Do, Eat, Drink,
Sleep, Stay safe, ...), each cut at a line, the whole at --max-chars (default 5000: the size
limit of this edition). Listings ({{see}}, {{eat}}, {{sleep}}...) become "Name (address; phone;
hours; price): description". "views" holds the length of the full guide, so that of two pages
that name the same place the fuller one ranks higher.

The text is Wikivoyage's, CC BY-SA 4.0 (the pages are also under the GFDL; the pack takes CC BY-SA
4.0): the file is under the same licence and says so in its "about" table; the app shows source and
licence with every answer. Run by .github/workflows/wikivoyage-pack.yml; tested by
__tests__/knowledge-pack-build-test.ts.
"""
import bz2
import html
import os
import re
import sqlite3
import sys
import xml.etree.ElementTree as ET

SOURCE = "Wikivoyage, en.wikivoyage.org"
LICENCE = "CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)"
DEFAULT_MAX_CHARS = 5000
SECTION_CHARS = 1300
MIN_CHARS = 300
# The sections a traveller asks about, in the order they are kept.
SECTIONS = [
    "understand", "get in", "get around", "see", "do", "eat", "drink", "sleep", "stay safe",
    "buy", "cope", "connect", "respect", "stay healthy", "talk", "go next",
]
LISTING = {"see", "do", "buy", "eat", "drink", "sleep", "go", "listing", "vcard", "marker", "city"}

_COMMENT = re.compile(r"<!--.*?-->", re.S)
_REF = re.compile(r"<ref[^>]*?/>|<ref[^>]*>.*?</ref>", re.S)
_FILE = re.compile(r"\[\[(?:File|Image|Media):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", re.I)
_CATEGORY = re.compile(r"\[\[(?:Category|[a-z]{2,3}(?:-[a-z]+)?):[^\]]*\]\]", re.I)
_LINK = re.compile(r"\[\[([^\[\]]*)\]\]")
_EXT = re.compile(r"\[(?:https?://|//)\S+(?:\s+([^\]]*))?\]")
_TEMPLATE = re.compile(r"\{\{([^{}]*)\}\}")
_TAG = re.compile(r"</?[a-zA-Z][^>]*>")
_HEADING = re.compile(r"^(={2,6})\s*(.*?)\s*\1\s*$")


def _split(body):
    """The template's name and its arguments: positional list and name=value dict."""
    parts = body.split("|")
    name = parts[0].strip().lower()
    pos, named = [], {}
    for p in parts[1:]:
        k, eq, v = p.partition("=")
        if eq and re.fullmatch(r"\s*[A-Za-z_ -]+\s*", k):
            named[k.strip().lower().replace(" ", "")] = v.strip()
        else:
            pos.append(p.strip())
    return name, pos, named


def listing(named, pos):
    """One listing as a line: "Name (address; phone; hours; price): description"."""
    name = named.get("name") or (pos[0] if pos else "")
    if not name:
        return ""
    facts = [
        named.get("address", ""),
        named.get("directions", ""),
        named.get("phone", "") or named.get("tollfree", ""),
        ("open " + named["hours"]) if named.get("hours") else "",
        named.get("price", ""),
    ]
    facts = [f for f in (x.strip() for x in facts) if f]
    head = f"{name} ({'; '.join(facts)})" if facts else name
    content = named.get("content", "").strip()
    return f"{head}: {content}" if content else head


def _template(m):
    name, pos, named = _split(m.group(1))
    if name in LISTING:
        return listing(named, pos)
    if name in ("dm", "dmn", "nbsp", "nb"):
        return " "
    return ""  # banners, maps, status boxes, navigation: not text


def clean(text):
    """Wikitext to plain text: links flattened, templates removed (listings kept as lines)."""
    text = _COMMENT.sub("", text)
    text = _REF.sub("", text)
    text = _FILE.sub("", text)
    text = _CATEGORY.sub("", text)
    text = _LINK.sub(lambda m: m.group(1).split("|")[-1], text)
    for _ in range(10):  # innermost template first
        new = _TEMPLATE.sub(_template, text)
        if new == text:
            break
        text = new
    text = re.sub(r"\{\{|\}\}", "", text)
    text = _EXT.sub(lambda m: m.group(1) or "", text)
    text = _TAG.sub("", text)
    text = text.replace("'''", "").replace("''", "")
    text = re.sub(r"__[A-Z]+__", "", text)
    return html.unescape(text).replace("\u00a0", " ")


def tidy_line(line):
    line = re.sub(r"\s+", " ", line).strip()
    line = re.sub(r"\(\s*[;,]?\s*\)", "", line)
    line = re.sub(r"^[*#:;]+\s*", "- ", line) if re.match(r"^[*#:;]", line) else line
    return line.strip()


def has_words(s):
    return bool(re.search(r"[^\W\d_]{3}", s))


def sections(text):
    """[(heading lower-cased or '' for the opening, [lines])] of the cleaned text. A sub-heading's
    lines belong to its parent section."""
    out = [("", [])]
    for raw in text.split("\n"):
        h = _HEADING.match(raw.strip())
        if h:
            if len(h.group(1)) == 2:
                out.append((h.group(2).strip().lower(), []))
            elif out[-1][0]:
                out[-1][1].append(h.group(2).strip() + ":")
            continue
        line = tidy_line(raw)
        if line and has_words(line):
            out[-1][1].append(line)
    return out


def fit(lines, limit):
    """Lines up to [limit] characters, whole lines (a long one is cut at a word)."""
    out, n = [], 0
    for line in lines:
        room = limit - n
        if room < 40:
            break
        if len(line) > room:
            line = line[:room].rsplit(" ", 1)[0] + "…"
        out.append(line)
        n += len(line) + 1
    return out


def render(text, max_chars=DEFAULT_MAX_CHARS):
    """(the guide kept to [max_chars], the length of the whole guide)."""
    secs = sections(clean(text))
    total = sum(len(l) + 1 for _, ls in secs for l in ls)
    by = {}
    for h, ls in secs:
        by.setdefault(h, []).extend(ls)
    parts = []
    intro = fit(by.get("", []), 900)
    if intro:
        parts.append("\n".join(intro))
    for h in SECTIONS:
        ls = by.get(h)
        if ls:
            parts.append(f"{h.capitalize()}\n" + "\n".join(fit(ls, SECTION_CHARS)))
    # A guide with little in the usual sections (a phrasebook, a travel topic) keeps its other
    # sections, in the order it has them, up to the limit.
    if sum(len(p) for p in parts) < max_chars // 2:
        for h, ls in secs:
            if h and h not in SECTIONS and ls and h not in ("see also", "external links", "references"):
                parts.append(f"{h.capitalize()}\n" + "\n".join(fit(ls, SECTION_CHARS)))
    body = "\n\n".join(parts)
    if len(body) > max_chars:
        body = body[:max_chars].rsplit("\n", 1)[0].rstrip() + "\n…"
    return body, total


def pages(path):
    opener = bz2.open if path.endswith(".bz2") else open
    with opener(path, "rb") as f:
        title, ns, text = None, None, None
        for ev, el in ET.iterparse(f, events=("end",)):
            tag = el.tag.rsplit("}", 1)[-1]
            if tag == "title":
                title = el.text
            elif tag == "ns":
                ns = el.text
            elif tag == "text":
                text = el.text or ""
            elif tag == "page":
                if ns == "0" and title and text and not text.lstrip().lower().startswith("#redirect"):
                    yield title, text
                title, ns, text = None, None, None
                el.clear()


def keep(title, text, body):
    if title == "Main Page" or len(body) < MIN_CHARS:
        return False
    # Pages that only point to other pages ("disambiguation") answer nothing.
    return not re.search(r"\{\{\s*disamb", text[:2000], re.I) and not title.endswith("(disambiguation)")


def build(src, dest, snapshot="", max_chars=DEFAULT_MAX_CHARS):
    if os.path.exists(dest):
        os.remove(dest)
    db = sqlite3.connect(dest)
    db.executescript(
        """
        PRAGMA journal_mode = OFF;
        PRAGMA synchronous = OFF;
        CREATE TABLE article (id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0);
        CREATE VIRTUAL TABLE find USING fts5 (
          title, text, content = 'article', content_rowid = 'id',
          tokenize = 'porter unicode61 remove_diacritics 2', detail = column, columnsize = 0
        );
        CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        """
    )
    n = 0
    show = set(filter(None, os.environ.get("SHOW_PAGES", "").split(",")))
    for title, wikitext in pages(src):
        body, total = render(wikitext, max_chars)
        if title in show:
            print(f"show {title!r}: {len(wikitext)} chars of wikitext, {total} of text, kept {len(body)}\n{body[:1500]}", file=sys.stderr, flush=True)
        if not keep(title, wikitext, body):
            continue
        n += 1
        db.execute("INSERT INTO article (id, title, text, views) VALUES (?, ?, ?, ?)", (n, title, body, total))
        db.execute("INSERT INTO find (rowid, title, text) VALUES (?, ?, ?)", (n, title, body))
    about = {
        "source": SOURCE,
        "licence": LICENCE,
        "snapshot": snapshot,
        "lang": "en",
        "articles": str(n),
        "ranking": "views holds the length of the full guide",
        "changes": f"Plain text; sections kept in a traveller's order and cut at {max_chars} characters a guide; listings joined into one line each; maps, images and navigation boxes left out.",
        "base_url": "https://en.wikivoyage.org/wiki/",
        "cjk": "0",
    }
    db.executemany("INSERT INTO about (key, value) VALUES (?, ?)", about.items())
    db.execute("INSERT INTO find (find) VALUES ('optimize')")
    db.commit()
    db.execute("VACUUM")
    db.close()
    return n


if __name__ == "__main__":
    args = [a for a in sys.argv[1:]]
    cap = DEFAULT_MAX_CHARS
    if "--max-chars" in args:
        i = args.index("--max-chars")
        cap = int(args[i + 1])
        del args[i : i + 2]
    if len(args) < 2:
        sys.exit(__doc__)
    count = build(args[0], args[1], args[2] if len(args) > 2 else "", cap)
    print(f"{count} articles, {os.path.getsize(args[1])} bytes")
