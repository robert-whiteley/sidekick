#!/usr/bin/env python3
"""Builds an offline Wikipedia pack: the opening of the most-read articles of one Wikipedia in one
SQLite file with a full-text index, which the app downloads on request and searches on the phone
(src/engine/knowledge-packs.ts). Our own format: no Kiwix or ZIM code is used (libzim and
libkiwix are GPL).

  python3 scripts/build-wikipedia-pack.py <articles> <out.sqlite> [--views top.tsv] [--top N]
      [--snapshot S] [--lang en] [--views-month 2026-11]

<articles> is a .parquet or .jsonl file, or "hf:<dataset>:<folder>" (for example
hf:wikimedia/wikipedia:20231101.en): the dataset's shards are fetched one by one and deleted
after use, so a runner needs little disk. Rows hold "title" and "text" (plain text).
--views is the output of scripts/wiki-top-views.py; with --top N only the N most-read titles that
the articles hold are kept (the views file may list more), ordered by views (row 1 is the most read). Without --views every
article is kept (a size measurement).

The text is Wikipedia's, CC BY-SA 4.0: the file is under the same licence and says so in its
"about" table; the app shows source and licence with every answer drawn from it. Run by
.github/workflows/wikipedia-pack.yml; tested by __tests__/knowledge-pack-build-test.ts.
"""
import argparse
import importlib.util
import json
import os
import sqlite3
import sys
import tempfile
import time
import urllib.request

_here = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("enc", os.path.join(_here, "build-encyclopedia.py"))
enc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(enc)

LICENCE = enc.LICENCE
UA = "sidekick-pack-build/1 (CI build of an open data file)"
SCHEMA = """
PRAGMA journal_mode = OFF;
PRAGMA synchronous = OFF;
CREATE TABLE article (id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0);
CREATE VIRTUAL TABLE find USING fts5 (
  title, text, content = 'article', content_rowid = 'id',
  tokenize = 'porter unicode61 remove_diacritics 2', detail = column, columnsize = 0
);
CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


# The encyclopedia script's own index (phrase search, column sizes): for the size measurement.
LEGACY_INDEX = ", detail = column, columnsize = 0"


def _get(url, dest=None, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                if dest is None:
                    return r.read()
                with open(dest, "wb") as f:
                    while chunk := r.read(1 << 20):
                        f.write(chunk)
                return None
        except Exception as e:  # noqa: BLE001 - retried, then raised
            if k == tries - 1:
                raise
            print(f"retry {url}: {e}", file=sys.stderr)
            time.sleep(5 * (k + 1))


def hf_shards(spec):
    """Rows of every parquet shard of a Hugging Face dataset folder, one shard on disk at a time."""
    _, dataset, folder = spec.split(":", 2)
    listing = json.loads(_get(f"https://huggingface.co/api/datasets/{dataset}/tree/main/{folder}"))
    names = sorted(e["path"] for e in listing if e["path"].endswith(".parquet"))
    if not names:
        raise SystemExit(f"no shards in {spec}")
    with tempfile.TemporaryDirectory() as tmp:
        for i, path in enumerate(names):
            dest = os.path.join(tmp, "shard.parquet")
            _get(f"https://huggingface.co/datasets/{dataset}/resolve/main/{path}", dest)
            print(f"shard {i + 1}/{len(names)} {os.path.getsize(dest)} bytes", file=sys.stderr, flush=True)
            yield from enc.rows(dest)
            os.remove(dest)


def articles(src):
    return hf_shards(src) if src.startswith("hf:") else enc.rows(src)


def read_views(path):
    ranked = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            title, _, v = line.rstrip("\n").partition("\t")
            if title and v.isdigit():
                ranked[title] = int(v)
    return ranked


def build(src, dest, snapshot="", lang="en", views=None, top=0, views_month="", legacy_index=False, probe=()):
    ranked = read_views(views) if views else None
    if os.path.exists(dest):
        os.remove(dest)
    db = sqlite3.connect(dest)
    db.executescript(SCHEMA.replace(LEGACY_INDEX, "") if legacy_index else SCHEMA)

    def add(n, title, v, body):
        db.execute("INSERT INTO article (id, title, text, views) VALUES (?, ?, ?, ?)", (n, title, body, v))
        db.execute("INSERT INTO find (rowid, title, text) VALUES (?, ?, ?)", (n, title, body))

    kept = {}  # ranked: title -> (views, opening); only the wanted titles are held in memory
    seen = set()
    count = 0
    for title, text in articles(src):
        title = (title or "").strip()
        if title in probe:  # a check that well-known pages are not lost on the way
            body = enc.opening(text or "")
            print(f"probe {title!r}: views {ranked.get(title) if ranked else None}, "
                  f"opening {len(body)} chars, kept {enc.keep(title, body)}", file=sys.stderr, flush=True)
        if not title or title in seen or (ranked is not None and title not in ranked):
            continue
        body = enc.opening(text or "")
        if not enc.keep(title, body):
            continue
        seen.add(title)
        if ranked is None:  # every article: written as it comes (millions of rows)
            count += 1
            add(count, title, 0, body)
            if count % 200000 == 0:
                print(f"{count} articles", file=sys.stderr, flush=True)
        else:
            kept[title] = (ranked[title], body)
    if ranked is not None:
        # The views file may name more titles than wanted (some are not in the snapshot): the
        # most read N that the articles hold are kept, row 1 the most read.
        order = sorted(kept.items(), key=lambda kv: (-kv[1][0], kv[0]))
        if top:
            order = order[:top]
        for n, (title, (v, body)) in enumerate(order, 1):
            add(n, title, v, body)
            count = n
    about = {
        "source": f"Wikipedia, {lang}.wikipedia.org",
        "licence": LICENCE,
        "snapshot": snapshot,
        "lang": lang,
        "articles": str(count),
        "ranking": f"page views {views_month}" if ranked is not None else "none (all articles)",
        "changes": "Only the opening of each article is kept; pages that list the meanings of a name and very short pages are left out.",
        "base_url": f"https://{lang}.wikipedia.org/wiki/",
    }
    db.executemany("INSERT INTO about (key, value) VALUES (?, ?)", about.items())
    db.execute("INSERT INTO find (find) VALUES ('optimize')")
    db.commit()
    db.execute("VACUUM")
    db.close()
    return count


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("articles")
    ap.add_argument("out")
    ap.add_argument("--views")
    ap.add_argument("--top", type=int, default=0)
    ap.add_argument("--probe", default="", help="titles to report on while reading, commas between")
    ap.add_argument("--snapshot", default="")
    ap.add_argument("--lang", default="en")
    ap.add_argument("--views-month", default="")
    ap.add_argument("--legacy-index", action="store_true", help="the encyclopedia script's full index")
    a = ap.parse_args()
    n = build(a.articles, a.out, a.snapshot, a.lang, a.views, a.top, a.views_month, a.legacy_index, tuple(t for t in a.probe.split(",") if t))
    print(f"{n} articles, {os.path.getsize(a.out)} bytes")
