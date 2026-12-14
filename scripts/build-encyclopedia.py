#!/usr/bin/env python3
"""Builds the optional offline encyclopedia: the opening of every Simple English Wikipedia
article in one SQLite file with a full-text index, which the app downloads and searches on the
phone (src/web/encyclopedia.ts).

  python3 scripts/build-encyclopedia.py <articles.parquet | articles.jsonl> <out.sqlite> [snapshot]

Input rows hold "title" and "text" (plain text, as in the wikimedia/wikipedia dataset). The
text is Wikipedia's, under CC BY-SA 4.0: the file this writes is under the same licence and says
so in its "about" table; the app shows the source and licence with every answer drawn from it.
Run by .github/workflows/encyclopedia.yml; tested by __tests__/encyclopedia-build-test.ts.
"""
import json
import os
import re
import sqlite3
import sys

MAX_CHARS = 1200  # the opening of an article: what a short answer needs
MIN_CHARS = 80  # shorter than this says nothing
SOURCE = "Simple English Wikipedia (simple.wikipedia.org)"
LICENCE = "CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)"


def rows(path):
    if isinstance(path, (list, tuple)):  # several files, one after the other
        for one in path:
            yield from rows(one)
        return
    if path.endswith(".jsonl"):
        with open(path, encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    r = json.loads(line)
                    yield r["title"], r["text"]
        return
    import pyarrow.parquet as pq  # only in the workflow

    for batch in pq.ParquetFile(path).iter_batches(batch_size=2000, columns=["title", "text"]):
        for title, text in zip(batch.column("title").to_pylist(), batch.column("text").to_pylist()):
            yield title, text


def opening(text):
    """The first paragraphs of an article, at most MAX_CHARS, ending on a whole sentence."""
    out = ""
    for para in re.split(r"\n\s*\n", text.strip()):
        para = re.sub(r"\s+", " ", para).strip()
        # A heading line or a list of links ("Related pages", "References") ends the opening.
        if not para or (len(para) < 40 and not para.endswith((".", "!", "?", ":"))):
            if out:
                break
            continue
        out = f"{out}\n{para}" if out else para
        if len(out) >= MAX_CHARS:
            break
    if len(out) > MAX_CHARS:
        cut = out[:MAX_CHARS]
        end = max(cut.rfind(". "), cut.rfind(".\n"))
        out = cut[: end + 1] if end > MAX_CHARS // 2 else cut.rsplit(" ", 1)[0] + "…"
    return out


def keep(title, text):
    if len(text) < MIN_CHARS:
        return False
    # A page that only lists the meanings of a name answers nothing by itself.
    head = text[:200].lower()
    return not ("may refer to" in head or "can mean" in head or "may mean" in head)


def build(src, dest, snapshot):
    if os.path.exists(dest):
        os.remove(dest)
    db = sqlite3.connect(dest)
    db.executescript(
        """
        PRAGMA journal_mode = OFF;
        PRAGMA synchronous = OFF;
        CREATE TABLE article (id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL);
        CREATE VIRTUAL TABLE find USING fts5 (
          title, text, content = 'article', content_rowid = 'id',
          tokenize = 'porter unicode61 remove_diacritics 2'
        );
        CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        """
    )
    n = 0
    seen = set()
    for title, text in rows(src):
        title = (title or "").strip()
        body = opening(text or "")
        if not title or title in seen or not keep(title, body):
            continue
        seen.add(title)
        n += 1
        db.execute("INSERT INTO article (id, title, text) VALUES (?, ?, ?)", (n, title, body))
        db.execute("INSERT INTO find (rowid, title, text) VALUES (?, ?, ?)", (n, title, body))
    about = {"source": SOURCE, "licence": LICENCE, "snapshot": snapshot, "articles": str(n)}
    db.executemany("INSERT INTO about (key, value) VALUES (?, ?)", about.items())
    db.execute("INSERT INTO find (find) VALUES ('optimize')")
    db.commit()
    db.execute("VACUUM")
    db.close()
    return n


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    count = build(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "")
    print(f"{count} articles, {os.path.getsize(sys.argv[2])} bytes")
