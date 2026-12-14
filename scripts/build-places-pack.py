#!/usr/bin/env python3
"""Builds an offline places pack: the named places of one country (cafes, pharmacies, shops,
hotels, museums, petrol stations...) in one SQLite file with a full-text index and a position
index, which the app downloads on request and searches on the phone ("cafes near me", "a
pharmacy", with no signal; src/engine/knowledge-packs.ts, src/engine/places-logic.ts).

  python3 scripts/build-places-pack.py <source> <out.sqlite> --country GB --bbox xmin,ymin,xmax,ymax
      [--release 2026-11-18.0] [--min-confidence 0.6] [--max-rows 600000]

<source> is a .jsonl file of places (the tests), a .parquet file or glob, or "overture:<release>"
(for example overture:2026-11-18.0), which reads the Overture Maps places theme straight from its
public bucket with DuckDB (a bounding box filter reads only the part of the files that covers the
country). Overture's places are released under CDLA-Permissive-2.0 (the sources of the
records are CDLA-Permissive-2.0, Apache-2.0 or CC0-1.0; the build prints the count by licence and
leaves out a record with any other source); the data comes from Meta, Microsoft, Foursquare, Uberall,
AllThePlaces and PinMeTo, and the notice names Overture Maps Foundation.

What is kept: places with a name, in the country (the address's country, or none given), open
(not permanently closed), with a confidence of at least --min-confidence, the most confident
--max-rows of them (the size limit of the edition), the everyday categories first (food and drink, health care, shopping, lodging, transport, entertainment, public services), then the rest. Per place: name, kind (the category as plain
words, "coffee shop"), position, address line, phone, website. The full-text index covers the
name and every word of the category and its parents ("restaurant" finds a "mexican restaurant").
Opening hours are not in Overture's places, so the pack has none.

Run by .github/workflows/places-pack.yml; tested by __tests__/places-pack-build-test.ts.
"""
import argparse
import json
import os
import re
import sqlite3
import sys

SOURCE = "Overture Maps Foundation, places theme"
LICENCE = "CDLA-Permissive-2.0 (https://cdla.dev/permissive-2-0/)"
OK_LICENCES = {"CDLA-Permissive-2.0", "Apache-2.0", "CC0-1.0"}
# The first level of Overture's category hierarchy that people look for on the go; places of these
# come first when the edition's size limit cuts the list, then the rest, each by confidence.
EVERYDAY = ["food_and_drink", "health_care", "shopping", "lodging", "travel_and_transportation",
            "arts_and_entertainment", "community_and_government"]
SCHEMA = """
PRAGMA journal_mode = OFF;
PRAGMA synchronous = OFF;
CREATE TABLE place (id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
  addr TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', web TEXT NOT NULL DEFAULT '', conf REAL NOT NULL DEFAULT 0);
CREATE INDEX place_lat ON place (lat);
CREATE VIRTUAL TABLE find USING fts5 (
  name, kinds, content = 'place', content_rowid = 'id',
  tokenize = 'unicode61 remove_diacritics 2', detail = column, columnsize = 0
);
CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


def words(label):
    """"coffee_shop" -> "coffee shop"."""
    return re.sub(r"\s+", " ", (label or "").replace("_", " ")).strip()


def host(url):
    """A website as short text: no scheme, no "www.", no trailing slash, at most 80 characters."""
    u = re.sub(r"^https?://(www\.)?", "", (url or "").strip()).rstrip("/")
    return u[:80]


def to_place(r):
    """A record of Overture's places (a dict as the theme's columns give it) as the pack's fields,
    or None when it is not wanted."""
    name = ((r.get("names") or {}).get("primary") or "").strip()
    if not name or r.get("operating_status") == "closed":
        return None
    bbox = r.get("bbox") or {}
    lon, lat = bbox.get("xmin"), bbox.get("ymin")
    if lon is None or lat is None:
        return None
    tax = r.get("taxonomy") or {}
    primary = tax.get("primary") or r.get("basic_category") or ""
    chain = [primary] + list(tax.get("alternates") or []) + list(tax.get("hierarchy") or [])
    seen, kinds = set(), []
    for c in chain:
        w = words(c)
        if w and w not in seen:
            seen.add(w)
            kinds.append(w)
    kind = words(primary) or (kinds[0] if kinds else "place")
    addr = (r.get("addresses") or [{}])[0] or {}
    line = ", ".join(x for x in (addr.get("freeform"), addr.get("locality")) if x)
    return {
        "name": name,
        "kind": kind,
        "kinds": " ".join(kinds) or kind,
        "lat": round(float(lat), 5),
        "lon": round(float(lon), 5),
        "addr": line,
        "phone": ((r.get("phones") or [""])[0] or "").strip(),
        "web": host((r.get("websites") or [""])[0]),
        "conf": round(float(r.get("confidence") or 0), 2),
        "everyday": bool((tax.get("hierarchy") or [""])[0] in EVERYDAY),
        "country": addr.get("country") or "",
    }


def jsonl_rows(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)


COLUMNS = "names, taxonomy, basic_category, confidence, addresses, phones, websites, operating_status, bbox, sources"


def overture_rows(src, bbox, min_conf, cap, country):
    """The wanted records from Overture's parquet files, filtered and ordered by DuckDB."""
    import duckdb  # only the build needs it

    xmin, ymin, xmax, ymax = bbox
    path = f"s3://overturemaps-us-west-2/release/{src[len('overture:'):]}/theme=places/type=place/*" if src.startswith("overture:") else src
    con = duckdb.connect()
    if path.startswith("s3://"):
        con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region = 'us-west-2';")
    cur = con.execute(
        "SELECT count(*) FILTER (confidence >= 0.5), count(*) FILTER (confidence >= 0.7), count(*) FILTER (confidence >= 0.85), "
        "count(*) FILTER (confidence >= 0.95) FROM read_parquet(?) "
        "WHERE bbox.xmin >= ? AND bbox.xmax <= ? AND bbox.ymin >= ? AND bbox.ymax <= ? "
        "AND (addresses[1].country = ? OR addresses[1].country IS NULL) AND names.primary IS NOT NULL",
        [path, xmin, xmax, ymin, ymax, country],
    )
    print("named places in the country by confidence (>=0.5, >=0.7, >=0.85, >=0.95):", cur.fetchone(), file=sys.stderr)
    cur = con.execute(
        "SELECT taxonomy.hierarchy[1] AS top, count(*) AS n FROM read_parquet(?) "
        "WHERE bbox.xmin >= ? AND bbox.xmax <= ? AND bbox.ymin >= ? AND bbox.ymax <= ? "
        "AND (addresses[1].country = ? OR addresses[1].country IS NULL) AND names.primary IS NOT NULL AND confidence >= ? "
        "GROUP BY 1 ORDER BY 2 DESC",
        [path, xmin, xmax, ymin, ymax, country, min_conf],
    )
    print(f"named places at confidence >= {min_conf} by top category:", cur.fetchall(), file=sys.stderr)
    # More than the cap is read: closed places and those with another source licence are dropped
    # after, in Python (the same rule the tests run).
    cur = con.execute(
        f"SELECT {COLUMNS} FROM read_parquet(?) "
        "WHERE bbox.xmin >= ? AND bbox.xmax <= ? AND bbox.ymin >= ? AND bbox.ymax <= ? "
        "AND (addresses[1].country = ? OR addresses[1].country IS NULL) "
        "AND names.primary IS NOT NULL AND confidence >= ? "
        "ORDER BY list_contains(?, taxonomy.hierarchy[1]) DESC NULLS LAST, confidence DESC LIMIT ?",
        [path, xmin, xmax, ymin, ymax, country, min_conf, EVERYDAY, cap * 2],
    )
    names = [d[0] for d in cur.description]
    while True:
        batch = cur.fetchmany(20000)
        if not batch:
            break
        for row in batch:
            yield dict(zip(names, row))


def licences(r):
    return {s.get("license") for s in (r.get("sources") or []) if s}


def build(src, dest, country, bbox, release="", min_conf=0.6, cap=600000, max_other=0.01):
    if os.path.exists(dest):
        os.remove(dest)
    rows = jsonl_rows(src) if src.endswith(".jsonl") else overture_rows(src, bbox, min_conf, cap, country)
    got, bad, by_licence = [], 0, {}
    for r in rows:
        for lic in licences(r):
            by_licence[lic] = by_licence.get(lic, 0) + 1
        if not licences(r) <= OK_LICENCES:  # never take a record with a share-alike or other source
            bad += 1
            continue
        if float(r.get("confidence") or 0) < min_conf:
            continue
        p = to_place(r)
        if p is None or (p["country"] and p["country"] != country):
            continue
        got.append(p)
    print("sources by licence:", by_licence, file=sys.stderr)
    print(f"left out for another source licence: {bad}", file=sys.stderr)
    if bad > max_other * max(1, len(got) + bad):
        raise SystemExit(f"more than {max_other:.0%} of the records have a source licence that is not CDLA-Permissive-2.0, Apache-2.0 or CC0-1.0")
    got.sort(key=lambda p: (not p["everyday"], -p["conf"], p["name"]))
    got = got[:cap]
    db = sqlite3.connect(dest)
    db.executescript(SCHEMA)
    for n, p in enumerate(got, 1):
        db.execute(
            "INSERT INTO place (id, name, kind, lat, lon, addr, phone, web, conf) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (n, p["name"], p["kind"], p["lat"], p["lon"], p["addr"], p["phone"], p["web"], p["conf"]),
        )
        db.execute("INSERT INTO find (rowid, name, kinds) VALUES (?, ?, ?)", (n, p["name"], p["kinds"]))
    about = {
        "source": SOURCE,
        "licence": LICENCE,
        "release": release,
        "country": country,
        "places": str(len(got)),
        "min_confidence": str(min_conf),
        "sources": "Meta, Microsoft, Foursquare, Uberall, AllThePlaces, PinMeTo (as named in the Overture release)",
        "changes": f"Only named places of {country} that are open and of confidence {min_conf} or more, at most {cap}: everyday categories first, then by confidence; name, kind, position, address, phone and website; no hours.",
        "base_url": "",
    }
    db.executemany("INSERT INTO about (key, value) VALUES (?, ?)", about.items())
    db.execute("INSERT INTO find (find) VALUES ('optimize')")
    db.commit()
    db.execute("VACUUM")
    db.close()
    if got:
        print(f"kept: {len(got)} places, {sum(1 for p in got if p['everyday'])} of everyday categories, lowest confidence {min(p['conf'] for p in got)}", file=sys.stderr)
    return len(got)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source")
    ap.add_argument("out")
    ap.add_argument("--country", required=True, help="ISO 3166 alpha-2 code, as in Overture's addresses")
    ap.add_argument("--bbox", required=True, help="xmin,ymin,xmax,ymax of the country (a coarse box: the address's country decides)")
    ap.add_argument("--release", default="")
    ap.add_argument("--min-confidence", type=float, default=0.6)
    ap.add_argument("--max-rows", type=int, default=600000)
    ap.add_argument("--max-other-licence", type=float, default=0.01, help="share of records with another source licence that stops the build")
    a = ap.parse_args()
    box = tuple(float(x) for x in a.bbox.split(","))
    if len(box) != 4:
        sys.exit("--bbox needs four numbers")
    n = build(a.source, a.out, a.country, box, a.release or a.source.removeprefix("overture:"), a.min_confidence, a.max_rows, a.max_other_licence)
    print(f"{n} places, {os.path.getsize(a.out)} bytes")
