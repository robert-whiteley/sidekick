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
--gap-fill N asks the live Wikipedia API (the TextExtracts "intro" of up to 20 titles a request)
for the opening of the N most-read titles that the dataset lacks (it skips some very long pages,
for example Paris), so that the pack does not miss the pages people ask about most. Those openings
are the current text of the page, not the snapshot's; the "about" table says so.

The text is Wikipedia's, CC BY-SA 4.0: the file is under the same licence and says so in its
"about" table; the app shows source and licence with every answer drawn from it. Run by
.github/workflows/wikipedia-pack.yml; tested by __tests__/knowledge-pack-build-test.ts.
"""
import argparse
import importlib.util
import json
import os
import re
import sqlite3
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

_here = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("enc", os.path.join(_here, "build-encyclopedia.py"))
enc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(enc)

LICENCE = enc.LICENCE
GAP_FILL_MINUTES = 60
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

# Japanese (and Chinese) has no spaces between words, so the full-text index cannot split it: with
# --cjk every such character is indexed as a word of its own (the app searches the characters of a
# word as a phrase, which needs the full index detail), the text itself is stored as written.
CJK = re.compile("([\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff])")


def spaced(text):
    return re.sub(r"\s+", " ", CJK.sub(r" \1 ", text)).strip()


def schema(lang, cjk, legacy_index=False):
    """The tables: English text is stemmed (porter); other languages are not, as that stemmer is
    English; CJK is indexed character by character with full detail (phrases)."""
    sql = SCHEMA
    if lang != "en" or cjk:
        sql = sql.replace("porter unicode61", "unicode61")
    if cjk or legacy_index:
        sql = sql.replace(", detail = column, columnsize = 0", "")
    return sql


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


def api_openings(titles, lang="en"):
    """{title: plain-text intro} from the live API, 20 titles a request (TextExtracts)."""
    fixture = os.environ.get("WIKI_EXTRACTS_FILE")  # the tests' stand-in for the network
    if fixture:
        with open(fixture, encoding="utf-8") as f:
            have = json.load(f)
        return {t: have[t] for t in titles if t in have}
    out = {}
    # The API slows a client that asks fast (HTTP 429): ask one batch at a time, wait as long as it
    # says, and give up on what is not there when the budget is spent (the most-read go first).
    stop = time.time() + GAP_FILL_MINUTES * 60
    for i in range(0, len(titles), 20):
        if time.time() > stop:
            print("gap-fill: out of time, the rest is left out", file=sys.stderr)
            break
        batch = titles[i : i + 20]
        q = urllib.parse.urlencode(
            {"action": "query", "prop": "extracts", "exintro": 1, "explaintext": 1, "exlimit": 20,
             "redirects": 1, "format": "json", "formatversion": 2, "maxlag": 5, "titles": "|".join(batch)})
        data = None
        for attempt in range(8):
            try:
                req = urllib.request.Request(f"https://{lang}.wikipedia.org/w/api.php?{q}", headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=60) as r:
                    data = json.loads(r.read())
                if "error" in data:  # maxlag: the servers are busy
                    data = None
                    time.sleep(10)
                    continue
                break
            except urllib.error.HTTPError as e:
                wait = int(e.headers.get("Retry-After") or 0) if e.code in (429, 503) else 0
                if e.code not in (429, 503) and e.code < 500:
                    print(f"gap-fill batch {i // 20}: HTTP {e.code}", file=sys.stderr)
                    break
                time.sleep(min(300, max(wait, 20 * (attempt + 1))))
            except Exception as e:  # noqa: BLE001 - retried
                time.sleep(10 * (attempt + 1))
        if data is None:
            print(f"gap-fill batch {i // 20} failed", file=sys.stderr)
            continue
        q_ = data.get("query", {})
        back = {}  # asked-for title -> title the API answered with (normalised, redirected)
        for key in ("normalized", "redirects"):
            for m in q_.get(key, []):
                back[m["from"]] = m["to"]
        pages = {pg.get("title"): pg.get("extract") for pg in q_.get("pages", [])}
        for t in batch:
            got = t
            while got in back and back[got] != got:
                got = back[got]
            if pages.get(got):
                out[t] = pages[got]
        time.sleep(1.0)
    return out


def read_views(path):
    ranked = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            title, _, v = line.rstrip("\n").partition("\t")
            if title and v.isdigit():
                ranked[title] = int(v)
    return ranked


def build(src, dest, snapshot="", lang="en", views=None, top=0, views_month="", legacy_index=False, probe=(), gap_fill=0, cjk=False):
    ranked = read_views(views) if views else None
    if os.path.exists(dest):
        os.remove(dest)
    db = sqlite3.connect(dest)
    db.executescript(schema(lang, cjk, legacy_index))

    def add(n, title, v, body):
        db.execute("INSERT INTO article (id, title, text, views) VALUES (?, ?, ?, ?)", (n, title, body, v))
        if cjk:
            db.execute("INSERT INTO find (rowid, title, text) VALUES (?, ?, ?)", (n, spaced(title), spaced(body)))
        else:
            db.execute("INSERT INTO find (rowid, title, text) VALUES (?, ?, ?)", (n, title, body))

    kept = {}  # ranked: title -> (views, opening); only the wanted titles are held in memory
    seen = set()
    met = set()  # ranked titles the articles hold, kept or not
    count = 0
    for title, text in articles(src):
        title = (title or "").strip()
        if title in probe:  # a check that well-known pages are not lost on the way
            body = enc.opening(text or "")
            print(f"probe {title!r}: views {ranked.get(title) if ranked else None}, "
                  f"opening {len(body)} chars, kept {enc.keep(title, body)}", file=sys.stderr, flush=True)
        if not title or title in seen or (ranked is not None and title not in ranked):
            continue
        met.add(title)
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
    filled = 0
    if ranked is not None and gap_fill:
        missing = [t for t, _ in sorted(ranked.items(), key=lambda kv: (-kv[1], kv[0])) if t not in met]
        for title, text in api_openings(missing[:gap_fill], lang).items():
            body = enc.opening(text or "")
            if title in seen or not enc.keep(title, body):
                continue
            seen.add(title)
            kept[title] = (ranked[title], body)
            filled += 1
        print(f"gap fill: {filled} of {min(gap_fill, len(missing))} missing titles", file=sys.stderr, flush=True)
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
        "changes": "Only the opening of each article is kept; pages that list the meanings of a name and very short pages are left out."
        + (f" {filled} openings of very-much-read pages that the snapshot lacks are the page's current text." if filled else ""),
        "base_url": f"https://{lang}.wikipedia.org/wiki/",
        "cjk": "1" if cjk else "0",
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
    ap.add_argument("--gap-fill", type=int, default=0)
    ap.add_argument("--probe", default="", help="titles to report on while reading, commas between")
    ap.add_argument("--snapshot", default="")
    ap.add_argument("--lang", default="en")
    ap.add_argument("--views-month", default="")
    ap.add_argument("--cjk", action="store_true", help="index every Han/kana character as a word (ja, zh)")
    ap.add_argument("--legacy-index", action="store_true", help="the encyclopedia script's full index")
    a = ap.parse_args()
    n = build(a.articles, a.out, a.snapshot, a.lang, a.views, a.top, a.views_month, a.legacy_index, tuple(t for t in a.probe.split(",") if t), a.gap_fill, a.cjk)
    print(f"{n} articles, {os.path.getsize(a.out)} bytes")
