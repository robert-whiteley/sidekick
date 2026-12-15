#!/usr/bin/env python3
"""Builds the offline "reference web" pack: pages from a short list of sources whose licence lets
anyone copy and redistribute them, commercially too, as plain text split into passages, in one
SQLite file with a full-text index that the app downloads on request and searches on the phone
(src/engine/knowledge-packs.ts). It is one more pack beside Wikipedia and Wikivoyage, read by the
same look-up; unlike them every row has its own address, source and licence.

The sources (licence evidence: docs/research/offline-search.md, "Reference web pack"):
  medlineplus  MedlinePlus health topic summaries (U.S. National Library of Medicine), public
               domain; from NLM's own XML file of the health topics (medlineplus.gov/xml.html),
               which holds only the NLM-written summaries, not the licensed A.D.A.M., drug or herb
               content.
  govuk        GOV.UK guides, answers and detailed guides, Open Government Licence v3.0; from the
               GOV.UK search and content APIs (www.gov.uk/api/...). A page that names another
               copyright holder is left out.
  openstax     OpenStax textbooks whose collection states CC BY 4.0 (books under a NonCommercial
               licence are left out, by the licence in each book's own metadata); from OpenStax's
               own book repositories on GitHub (openstax/osbooks-*).
  mdn          MDN Web Docs prose, CC BY-SA 2.5 by Mozilla Contributors; from the mdn/content
               repository. Code blocks are left out (they are CC0 or MIT by date, and add bulk).
Left out, and why: CDC (its site refuses the CI machines, robots.txt included); the NHS website
(its OGL terms ask for a copy refreshed every 7 days or dated attribution, and forbid naming the
NHS on adapted copies); Wiktionary (already the dictionary pack); Stack Exchange (owner's
decision); wikiHow (NonCommercial).

  python3 scripts/build-reference-web-pack.py fetch <source> <out.jsonl> [--max N] [--repo DIR]
  python3 scripts/build-reference-web-pack.py build <out.sqlite> <snapshot> <in.jsonl>... [--max-chars N]

fetch needs the network and is run only by .github/workflows/reference-web-pack.yml: one request
at a time per host with a pause between them, robots.txt read first and obeyed, a fixed
User-Agent naming no one. build reads the fetched records ({"source", "title", "url", "text",
optional "attribution"}; the text is paragraphs separated by blank lines, "## " starting a
heading) and needs no network: it is what __tests__/reference-web-pack-test.ts runs.
"""
import hashlib
import html
import json
import os
import re
import sqlite3
import subprocess
import sys
import time
import urllib.parse
import urllib.request
import urllib.robotparser
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

UA = "sidekick-pack-build/1 (CI build of an open data file)"
PASSAGE_CHARS = 1100
MIN_PASSAGE = 120
MIN_PAGE = 200
DEFAULT_MAX_CHARS = 12000

# What the app shows for each source: the name on the source card, the licence, where the licence
# is, and the attribution the licence asks for.
SOURCES = {
    "medlineplus": {
        "name": "MedlinePlus",
        "licence": "Public domain (U.S. government work)",
        "licence_url": "https://medlineplus.gov/about/using/usingcontent/",
        "attribution": "MedlinePlus, National Library of Medicine (US). Health topic summaries, a U.S. government work in the public domain.",
    },
    "govuk": {
        "name": "GOV.UK",
        "licence": "Open Government Licence v3.0",
        "licence_url": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
        "attribution": "Contains public sector information licensed under the Open Government Licence v3.0.",
    },
    "openstax": {
        "name": "OpenStax",
        "licence": "CC BY 4.0",
        "licence_url": "https://creativecommons.org/licenses/by/4.0/",
        "attribution": "OpenStax, Rice University, CC BY 4.0. Access for free at openstax.org.",
    },
    "mdn": {
        "name": "MDN Web Docs",
        "licence": "CC BY-SA 2.5",
        "licence_url": "https://creativecommons.org/licenses/by-sa/2.5/",
        "attribution": "By Mozilla Contributors, CC BY-SA 2.5.",
    },
}

# ---------------------------------------------------------------------------------------------
# Text: HTML, OpenStax's CNXML and MDN's Markdown to paragraphs, then passages.
# ---------------------------------------------------------------------------------------------

_BLOCK = {"p", "li", "dt", "dd", "td", "th", "blockquote", "pre", "div", "section", "br", "tr", "summary"}
_HEAD = {"h1", "h2", "h3", "h4", "h5", "h6"}
_SKIP = {"script", "style", "nav", "header", "footer", "aside", "form", "figure", "noscript", "svg", "button", "img"}


class _Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.buf, self.skip, self.head, self.li = [], [], 0, False, False

    def flush(self):
        t = re.sub(r"\s+", " ", "".join(self.buf)).strip()
        self.buf = []
        if t:
            self.out.append(("## " + t) if self.head else ("- " + t if self.li else t))

    def handle_starttag(self, tag, attrs):
        if tag in _SKIP:
            self.skip += 1
        elif not self.skip and (tag in _BLOCK or tag in _HEAD):
            self.flush()
            self.head, self.li = tag in _HEAD, tag == "li"

    def handle_endtag(self, tag):
        if tag in _SKIP:
            self.skip = max(0, self.skip - 1)
        elif not self.skip and (tag in _BLOCK or tag in _HEAD):
            self.flush()
            self.head = self.li = False

    def handle_data(self, data):
        if not self.skip:
            self.buf.append(data)


def html_text(markup):
    """HTML to paragraphs separated by blank lines, a heading as "## Heading", a list item as
    "- item"; scripts, navigation, images and forms left out."""
    p = _Text()
    p.feed(markup or "")
    p.close()
    p.flush()
    return "\n\n".join(x for x in p.out if re.search(r"[^\W\d_]", x))


_SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])")


def _pieces(para, limit):
    """A paragraph longer than [limit] cut at sentence ends (a sentence still too long, at a word)."""
    if len(para) <= limit:
        return [para]
    words = []
    for s in _SENT.split(para):
        while len(s) > limit:
            cut = s[:limit].rsplit(" ", 1)[0] or s[:limit]
            words.append(cut)
            s = s[len(cut):].strip()
        words.append(s)
    out, cur = [], ""
    for s in words:
        if cur and len(cur) + 1 + len(s) > limit:
            out.append(cur)
            cur = s
        else:
            cur = (cur + " " + s).strip()
    if cur:
        out.append(cur)
    return out


def passages(title, text, limit=PASSAGE_CHARS, max_chars=DEFAULT_MAX_CHARS):
    """The page as passages of up to about [limit] characters, whole paragraphs where they fit:
    [(passage title, passage text)]. A passage is titled "Page: Heading" by the section it starts
    in; a short section goes on in the passage before it, its heading as a line. The page stops
    at [max_chars]."""
    out, heading, latest, cur, used = [], "", "", [], 0

    def close():
        nonlocal cur, heading
        if not cur:
            return
        body = "\n".join(cur)
        t = f"{title}: {heading}" if heading and heading.lower() != title.lower() else title
        if out and len(body) < MIN_PASSAGE and out[-1][0] == t and len(out[-1][1]) + len(body) < limit * 1.4:
            out[-1] = (t, out[-1][1] + "\n" + body)
        else:
            out.append((t, body))
        cur = []
        heading = latest

    for para in (p.strip() for p in text.split("\n\n")):
        if not para:
            continue
        if para.startswith("## "):
            # A new section starts a new passage, unless the one so far is short: then the
            # heading goes on as a line of it.
            latest = para[3:].strip()
            if cur and sum(len(c) + 1 for c in cur) >= limit // 2:
                close()
            if cur:
                cur.append(latest + ":")
            else:
                heading = latest
            continue
        for piece in _pieces(para, limit):
            if used + len(piece) > max_chars:
                close()
                return out
            if cur and sum(len(c) + 1 for c in cur) + len(piece) > limit:
                close()
            cur.append(piece)
            used += len(piece) + 1
    close()
    return out


# OpenStax CNXML ------------------------------------------------------------------------------

_CNX = "{http://cnx.rice.edu/cnxml}"
_MD = "{http://cnx.rice.edu/mdml}"
_COL = "{http://cnx.rice.edu/collxml}"
_MATH = "{http://www.w3.org/1998/Math/MathML}"
# Parts of a textbook page that are exercises, not explanation (the end-of-chapter questions).
_DRILL = re.compile(r"review|practice|exercise|problem|critical|homework|free-response|multiple-choice|test-prep|bring|interactive|reference|try-it|check-your|solution|activity|lab|footnote", re.I)
_DRILL_TITLE = re.compile(r"^(review questions|critical thinking|practice|homework|exercises?|problems|test prep|references|solutions?|bringing it together|chapter review|answer key|formula review)\b", re.I)


def _flat(el):
    return re.sub(r"\s+", " ", "".join(el.itertext())).strip()


def cnxml_text(xml):
    """An OpenStax page (CNXML) as (title, paragraphs): sections as "## " headings, lists as
    "- " items, glossary terms as "term: meaning"; exercises, figures, tables, media and
    end-of-chapter questions left out."""
    root = ET.fromstring(xml)
    title_el = root.find(f"{_CNX}title")
    title = _flat(title_el) if title_el is not None else ""
    out = []

    def walk(el):
        for c in el:
            tag = c.tag.replace(_CNX, "")
            klass = c.get("class", "")
            if tag in ("exercise", "figure", "table", "media", "image", "equation", "problem", "solution") or (klass and _DRILL.search(klass)):
                continue
            if tag == "title":
                t = _flat(c)
                if t:
                    out.append("## " + t)
            elif tag == "para":
                t = _flat(c)
                if t:
                    out.append(t)
            elif tag == "list":
                for item in c.findall(f"{_CNX}item"):
                    t = _flat(item)
                    if t:
                        out.append("- " + t)
            elif tag == "definition":
                term, meaning = c.find(f"{_CNX}term"), c.find(f"{_CNX}meaning")
                if term is not None and meaning is not None:
                    out.append(f"{_flat(term)}: {_flat(meaning)}")
            elif tag in ("section", "note", "content", "glossary", "example"):
                if tag == "section":
                    t = c.find(f"{_CNX}title")
                    if t is not None and _DRILL_TITLE.match(_flat(t)):
                        continue
                walk(c)

    content = root.find(f"{_CNX}content")
    if content is not None:
        walk(content)
    glossary = root.find(f"{_CNX}glossary")
    if glossary is not None:
        out.append("## Key terms")
        walk(glossary)
    # A heading with nothing under it says nothing.
    kept = [p for i, p in enumerate(out) if not (p.startswith("## ") and (i + 1 == len(out) or out[i + 1].startswith("## ")))]
    return title, "\n\n".join(kept)


def slugify(s):
    s = re.sub(r"[^\w\s-]", "", s.lower().replace("&", "and"))
    return re.sub(r"[\s_-]+", "-", s).strip("-")


def collection_pages(collection_xml):
    """A book's collection file as its metadata and its pages in order: ({title, slug, licence,
    lang}, [(module id, chapter title, chapter number or None, page number in chapter)]). A
    chapter is a part that holds pages; its first page is its introduction (number 0)."""
    root = ET.fromstring(collection_xml)
    lic = root.find(f".//{_MD}license")
    meta = {
        "title": _flat(root.find(f".//{_MD}title")),
        "slug": (root.find(f".//{_MD}slug").text or "").strip() if root.find(f".//{_MD}slug") is not None else "",
        "licence": lic.get("url", "") if lic is not None else "",
        "lang": (root.find(f".//{_MD}language").text or "").strip() if root.find(f".//{_MD}language") is not None else "",
    }
    pages, chapter_no = [], 0

    def walk(content, chapter):
        nonlocal chapter_no
        mods = content.findall(f"{_COL}module")
        number = None
        if chapter is not None and mods:
            chapter_no += 1
            number = chapter_no
        k = 0
        for c in content:
            if c.tag == f"{_COL}module":
                pages.append((c.get("document"), chapter or "", number, k))
                k += 1
            elif c.tag == f"{_COL}subcollection":
                t = c.find(f"{_MD}title")
                inner = c.find(f"{_COL}content")
                if inner is not None:
                    walk(inner, _flat(t) if t is not None else "")

    top = root.find(f"{_COL}content")
    if top is not None:
        walk(top, None)
    return meta, pages


def openstax_url(slug, number, k, page_title):
    """The page's address on openstax.org: "<chapter>-<section>-<title>" for a section,
    "<chapter>-introduction" for a chapter's first page; the book's page for the rest."""
    if not slug:
        return "https://openstax.org/"
    if number is None:
        return f"https://openstax.org/details/books/{slug}"
    if k == 0:
        return f"https://openstax.org/books/{slug}/pages/{number}-introduction"
    return f"https://openstax.org/books/{slug}/pages/{number}-{k}-{slugify(page_title)}"


def is_cc_by(url):
    """CC BY 4.0 itself: not NonCommercial, NoDerivatives or ShareAlike."""
    return bool(re.fullmatch(r"https?://creativecommons\.org/licenses/by/4\.0/?", (url or "").strip()))


# MDN Markdown ---------------------------------------------------------------------------------

_MDN_DROP_SECTIONS = re.compile(r"^(browser compatibility|specifications|see also|examples?|try it|formal (definition|syntax)|polyfill)$", re.I)
_BADGES = {
    "optional_inline": "(optional)",
    "deprecated_inline": "(deprecated)",
    "experimental_inline": "(experimental)",
    "non-standard_inline": "(non-standard)",
    "readonlyinline": "(read-only)",
}


def _macro(m):
    body = m.group(1).strip()
    name = re.match(r"[\w-]+", body)
    name = name.group(0).lower() if name else ""
    if name in _BADGES:
        return _BADGES[name]
    if re.search(r"sidebar|compat|specifications|example|livesample|embed|_header$|^previous|^next|cssinfo|^js_property_attributes|availableinworkers|securecontext|quicklinks|listsubpages|interactive", name):
        return ""
    args = re.findall(r'"([^"]*)"|\'([^\']*)\'', body)
    args = [a or b for a, b in args]
    if not args:
        return ""
    return args[1] if len(args) > 1 and name in ("glossary", "jsxref", "domxref", "cssxref", "htmlelement", "httpheader", "httpmethod", "httpstatus", "svgelement", "svgattr", "htmlattrxref", "event", "rfc") and args[1] else args[0]


def mdn_text(md):
    """An MDN page (front matter, Markdown and KumaScript macros) as (title, slug, paragraphs):
    links and macros to their words; code blocks, tables, live samples and the compatibility,
    specification and see-also sections left out."""
    title, slug = "", ""
    fm = re.match(r"^---\n(.*?)\n---\n", md, re.S)
    if fm:
        for line in fm.group(1).split("\n"):
            k, _, v = line.partition(":")
            v = v.strip().strip('"').strip("'")
            if k.strip() == "title":
                title = v
            elif k.strip() == "slug":
                slug = v
        md = md[fm.end():]
    md = re.sub(r"(?ms)^(```|~~~).*?^\1\s*$", "", md)  # code blocks
    md = re.sub(r"<!--.*?-->", "", md, flags=re.S)
    md = re.sub(r"\{\{\s*(.*?)\s*\}\}", _macro, md)
    out, drop, section_drop = [], False, False
    para = []

    def flush():
        if para:
            t = re.sub(r"\s+", " ", " ".join(para)).strip()
            if t and re.search(r"[^\W\d_]", t):
                out.append(t)
            para.clear()

    for raw in md.split("\n"):
        line = raw.rstrip()
        h = re.match(r"^(#{2,6})\s+(.*)$", line)
        if h:
            flush()
            heading = _inline(h.group(2))
            # A sub-heading of a section left out is left out with it.
            if len(h.group(1)) == 2:
                section_drop = bool(_MDN_DROP_SECTIONS.match(heading))
            drop = section_drop or bool(_MDN_DROP_SECTIONS.match(heading))
            if not drop:
                out.append("## " + heading)
            continue
        if drop:
            continue
        s = line.strip()
        if not s:
            flush()
            continue
        if s.startswith("|") or s.startswith("<") and not s.startswith("<code"):
            flush()
            continue
        item = re.match(r"^(?:[-*]|\d+\.)\s+(?:: )?(.*)$", s)
        definition = re.match(r"^- : (.*)$", s) or re.match(r"^: (.*)$", s)
        if definition:
            flush()
            if out and out[-1].startswith("- "):
                out[-1] = out[-1] + ": " + _inline(definition.group(1))
            else:
                out.append(_inline(definition.group(1)))
            continue
        if item:
            flush()
            words = _inline(item.group(1))
            if words:
                out.append("- " + words)
            continue
        if s.startswith(">"):
            s = s.lstrip("> ").replace("[!NOTE]", "").replace("[!WARNING]", "").replace("[!CALLOUT]", "")
        para.append(_inline(s))
    flush()
    kept = [p for i, p in enumerate(out) if not (p.startswith("## ") and (i + 1 == len(out) or out[i + 1].startswith("## ")))]
    return title, slug, "\n\n".join(kept)


def _inline(s):
    s = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", s)
    s = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", s)
    s = re.sub(r"\*\*|__|`", "", s)
    s = re.sub(r"(?<!\w)\*(?!\s)([^*]+)(?<!\s)\*(?!\w)", r"\1", s)
    s = re.sub(r"<[^>]+>", "", s)
    return html.unescape(s).strip()


# ---------------------------------------------------------------------------------------------
# Fetching (CI only): polite, robots.txt obeyed.
# ---------------------------------------------------------------------------------------------

class Polite:
    """One host's requests: robots.txt read once and obeyed, at most one request every [gap]
    seconds (or the Crawl-delay robots.txt asks for), retries on a server error."""

    def __init__(self, base, gap=0.5):
        self.base, self.gap, self.last = base.rstrip("/"), gap, 0.0
        self.robots = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(self.base + "/robots.txt", headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                self.robots.parse(r.read().decode("utf-8", "replace").splitlines())
        except Exception as e:  # no robots.txt: everything is allowed, as the standard says
            print(f"robots.txt of {self.base}: {e}", file=sys.stderr)
            self.robots.parse([])
        delay = self.robots.crawl_delay(UA)
        if delay:
            self.gap = max(self.gap, float(delay))

    def allowed(self, url):
        return self.robots.can_fetch(UA, url)

    def get(self, url):
        if not self.allowed(url):
            raise PermissionError(f"robots.txt disallows {url}")
        for attempt in range(4):
            wait = self.last + self.gap - time.time()
            if wait > 0:
                time.sleep(wait)
            self.last = time.time()
            try:
                req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
                with urllib.request.urlopen(req, timeout=120) as r:
                    return r.read()
            except urllib.error.HTTPError as e:
                if e.code in (404, 410):
                    return None
                if e.code not in (429, 500, 502, 503, 504) or attempt == 3:
                    raise
                time.sleep(10 * (attempt + 1))
            except (urllib.error.URLError, TimeoutError):
                if attempt == 3:
                    raise
                time.sleep(10 * (attempt + 1))
        return None


def fetch_medlineplus(out, limit):
    site = Polite("https://medlineplus.gov", gap=1.0)
    index = site.get("https://medlineplus.gov/xml.html").decode("utf-8", "replace")
    files = sorted(set(re.findall(r"mplus_topics_(\d{4}-\d{2}-\d{2})\.xml", index)))
    if not files:
        raise SystemExit("no health topics file listed on medlineplus.gov/xml.html")
    url = f"https://medlineplus.gov/xml/mplus_topics_{files[-1]}.xml"
    print(f"medlineplus: {url}", file=sys.stderr)
    root = ET.fromstring(site.get(url))
    n = 0
    for t in root.iter("health-topic"):
        if t.get("language") != "English":
            continue
        summary = t.find("full-summary")
        if summary is None or not (summary.text or "").strip():
            continue
        text = html_text(summary.text)
        also = [a.text.strip() for a in t.findall("also-called") if a.text and a.text.strip()]
        if also:
            text = "Also called: " + ", ".join(also) + "\n\n" + text
        out.write(json.dumps({"source": "medlineplus", "title": t.get("title"), "url": t.get("url"), "text": text}) + "\n")
        n += 1
        if limit and n >= limit:
            break
    return n


_OTHER_OWNER = re.compile(r"©|\(c\) [A-Z]|reproduced with (the )?permission|copyright of (?!the crown)|is not covered by the open government licen", re.I)


def govuk_text(item):
    """A GOV.UK content item as [(path, title, text)]: one page per part of a guide."""
    d = item.get("details") or {}

    def body(b):
        if isinstance(b, list):
            b = next((x.get("content", "") for x in b if x.get("content_type") == "text/html"), "")
        return html_text(b or "")

    base, title = item.get("base_path", ""), item.get("title", "")
    if d.get("parts"):
        out = []
        for i, p in enumerate(d["parts"]):
            path = base if i == 0 else f"{base}/{p.get('slug', '')}"
            out.append((path, title if i == 0 else f"{title}: {p.get('title', '')}", body(p.get("body"))))
        return out
    text = body(d.get("body"))
    intro = body(d.get("introductory_paragraph")) if d.get("introductory_paragraph") else ""
    desc = (item.get("description") or "").strip()
    return [(base, title, "\n\n".join(x for x in (desc if not text else "", intro, text) if x))]


def fetch_govuk(out, limit):
    site = Polite("https://www.gov.uk", gap=0.25)
    links = []
    for fmt in ("answer", "guide", "detailed_guide"):
        start = 0
        while True:
            q = urllib.parse.urlencode({"filter_format": fmt, "count": 1000, "start": start, "fields": "link", "order": "-popularity"})
            got = json.loads(site.get(f"https://www.gov.uk/api/search.json?{q}"))
            res = got.get("results", [])
            links += [r["link"] for r in res if r.get("link", "").startswith("/")]
            start += len(res)
            if not res or start >= got.get("total", 0):
                break
    print(f"govuk: {len(links)} pages listed", file=sys.stderr)
    n = skipped = 0
    for link in links:
        if limit and n >= limit:
            break
        try:
            raw = site.get(f"https://www.gov.uk/api/content{link}")
        except PermissionError as e:
            print(e, file=sys.stderr)
            continue
        if not raw:
            continue
        item = json.loads(raw)
        if item.get("locale", "en") != "en" or (item.get("withdrawn_notice") or {}).get("explanation"):
            continue
        for path, title, text in govuk_text(item):
            if _OTHER_OWNER.search(text):
                skipped += 1
                continue
            out.write(json.dumps({"source": "govuk", "title": title, "url": "https://www.gov.uk" + path, "text": text}) + "\n")
        n += 1
    print(f"govuk: {skipped} parts left out for naming another copyright holder", file=sys.stderr)
    return n


def _git(*args, cwd=None):
    subprocess.run(["git", *args], cwd=cwd, check=True, stdout=subprocess.DEVNULL)


def fetch_openstax(out, limit, workdir):
    """Every English OpenStax book under CC BY 4.0, from the book repositories (osbooks-*) of
    github.com/openstax, listed through GitHub's API."""
    token = os.environ.get("GH_TOKEN", "")
    repos, page = [], 1
    while True:
        req = urllib.request.Request(
            f"https://api.github.com/orgs/openstax/repos?per_page=100&page={page}",
            headers={"User-Agent": UA, **({"Authorization": f"Bearer {token}"} if token else {})},
        )
        with urllib.request.urlopen(req, timeout=60) as r:
            got = json.loads(r.read())
        if not got:
            break
        repos += [g["name"] for g in got if g["name"].startswith("osbooks-") and not g.get("archived") and g["name"] != "osbooks-playground"]
        page += 1
    print(f"openstax: {len(repos)} book repositories", file=sys.stderr)
    os.makedirs(workdir, exist_ok=True)
    n, books = 0, []
    for name in sorted(repos):
        d = os.path.join(workdir, name)
        try:
            if not os.path.isdir(d):
                _git("clone", "-q", "--depth", "1", "--filter=blob:none", "--sparse", f"https://github.com/openstax/{name}", d)
                _git("sparse-checkout", "set", "--no-cone", "/META-INF/", "/collections/", "/modules/*/index.cnxml", cwd=d)
        except subprocess.CalledProcessError as e:
            print(f"openstax: {name}: {e}", file=sys.stderr)
            continue
        cdir = os.path.join(d, "collections")
        for f in sorted(os.listdir(cdir)) if os.path.isdir(cdir) else []:
            meta, pages = collection_pages(open(os.path.join(cdir, f), "rb").read())
            if meta["lang"] != "en" or not is_cc_by(meta["licence"]):
                print(f"openstax: left out {meta['title']!r} ({meta['lang']}, {meta['licence']})", file=sys.stderr)
                continue
            books.append(meta["title"])
            attribution = f"{meta['title']}, OpenStax, Rice University, CC BY 4.0. Access for free at https://openstax.org/details/books/{meta['slug']}."
            for mod, chapter, number, k in pages:
                p = os.path.join(d, "modules", mod, "index.cnxml")
                if not os.path.exists(p):
                    continue
                try:
                    title, text = cnxml_text(open(p, "rb").read())
                except ET.ParseError:
                    continue
                if _DRILL_TITLE.match(title):
                    continue
                label = f"{title} ({meta['title']})" if title.lower() != "introduction" else f"{chapter} ({meta['title']})"
                out.write(json.dumps({"source": "openstax", "title": label, "url": openstax_url(meta["slug"], number, k, title), "text": text, "attribution": attribution}) + "\n")
                n += 1
        if limit and n >= limit:
            break
    print(f"openstax: {len(books)} books kept: {'; '.join(books)}", file=sys.stderr)
    return n


def fetch_mdn(out, limit, repo):
    """MDN's English pages from a checkout of github.com/mdn/content (files/en-us), the Firefox
    internals and release notes (mozilla/) left out."""
    base = os.path.join(repo, "files", "en-us")
    n = 0
    for dirpath, _dirs, files in sorted(os.walk(base)):
        rel = os.path.relpath(dirpath, base)
        if rel.split(os.sep)[0] == "mozilla" or "index.md" not in files:
            continue
        title, slug, text = mdn_text(open(os.path.join(dirpath, "index.md"), encoding="utf-8").read())
        if not title or not slug:
            continue
        out.write(json.dumps({"source": "mdn", "title": title, "url": f"https://developer.mozilla.org/en-US/docs/{slug}", "text": text}) + "\n")
        n += 1
        if limit and n >= limit:
            break
    return n


# ---------------------------------------------------------------------------------------------
# The pack.
# ---------------------------------------------------------------------------------------------

SCHEMA = """
PRAGMA journal_mode = OFF;
PRAGMA synchronous = OFF;
CREATE TABLE source (id INTEGER PRIMARY KEY, key TEXT NOT NULL, name TEXT NOT NULL, licence TEXT NOT NULL, licence_url TEXT NOT NULL, attribution TEXT NOT NULL);
CREATE TABLE page (id INTEGER PRIMARY KEY, title TEXT NOT NULL, url TEXT NOT NULL, source INTEGER NOT NULL, attribution TEXT);
CREATE TABLE article (id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, page INTEGER NOT NULL);
CREATE VIRTUAL TABLE find USING fts5 (
  title, text, content = 'article', content_rowid = 'id',
  tokenize = 'porter unicode61 remove_diacritics 2', detail = column, columnsize = 0
);
CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


def build(dest, snapshot, inputs, max_chars=DEFAULT_MAX_CHARS):
    """The pack from fetched records: one page row per address (the first record wins), its
    text cut into passages (an exact repeat of a passage already kept is left out), every
    passage in the full-text index. Returns {source: (pages, passages)}."""
    if os.path.exists(dest):
        os.remove(dest)
    db = sqlite3.connect(dest)
    db.executescript(SCHEMA)
    ids = {}
    for i, (key, s) in enumerate(SOURCES.items(), 1):
        db.execute("INSERT INTO source VALUES (?, ?, ?, ?, ?, ?)", (i, key, s["name"], s["licence"], s["licence_url"], s["attribution"]))
        ids[key] = i
    seen_url, seen_text = set(), set()
    counts = {k: [0, 0] for k in SOURCES}
    page_id = art_id = 0
    for path in inputs:
        with open(path, encoding="utf-8") as f:
            for line in f:
                if not line.strip():
                    continue
                r = json.loads(line)
                key, url, title = r.get("source"), (r.get("url") or "").strip(), (r.get("title") or "").strip()
                text = (r.get("text") or "").strip()
                if key not in SOURCES or not url.startswith("https://") or not title or len(text) < MIN_PAGE:
                    continue
                if url in seen_url and not url.startswith("https://openstax.org/details/"):
                    continue
                seen_url.add(url)
                parts = []
                for t, body in passages(title, text, max_chars=max_chars):
                    h = hashlib.sha1(body.encode()).digest()
                    if h in seen_text or len(body) < 40:
                        continue
                    seen_text.add(h)
                    parts.append((t, body))
                if not parts:
                    continue
                page_id += 1
                attribution = r.get("attribution") if r.get("attribution") != SOURCES[key]["attribution"] else None
                db.execute("INSERT INTO page VALUES (?, ?, ?, ?, ?)", (page_id, title, url, ids[key], attribution))
                total = sum(len(b) for _, b in parts)
                for t, body in parts:
                    art_id += 1
                    db.execute("INSERT INTO article VALUES (?, ?, ?, ?, ?)", (art_id, t, body, total, page_id))
                    db.execute("INSERT INTO find (rowid, title, text) VALUES (?, ?, ?)", (art_id, t, body))
                counts[key][0] += 1
                counts[key][1] += len(parts)
    about = {
        "source": "; ".join(f"{s['name']} ({s['licence']})" for k, s in SOURCES.items() if counts[k][0]),
        "licence": "Each page's own: see the source table (public domain, Open Government Licence v3.0, CC BY 4.0, CC BY-SA 2.5)",
        "snapshot": snapshot,
        "lang": "en",
        "articles": str(art_id),
        "pages": str(page_id),
        "ranking": "views holds the length of the page's kept text",
        "changes": f"Plain text split into passages of about {PASSAGE_CHARS} characters, each page cut at {max_chars}; images, navigation, code blocks (MDN), exercises and end-of-chapter questions (OpenStax) left out.",
        "base_url": "",
        "cjk": "0",
        "kind": "web",
    }
    db.executemany("INSERT INTO about (key, value) VALUES (?, ?)", about.items())
    db.execute("INSERT INTO find (find) VALUES ('optimize')")
    db.commit()
    db.execute("VACUUM")
    db.close()
    return {k: tuple(v) for k, v in counts.items()}


def _opt(args, name, default):
    if name in args:
        i = args.index(name)
        v = args[i + 1]
        del args[i : i + 2]
        return v
    return default


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    cmd = args.pop(0)
    if cmd == "build":
        cap = int(_opt(args, "--max-chars", DEFAULT_MAX_CHARS))
        if len(args) < 3:
            sys.exit(__doc__)
        got = build(args[0], args[1], args[2:], cap)
        for k, (pages, parts) in got.items():
            print(f"{k}: {pages} pages, {parts} passages")
        print(f"{os.path.getsize(args[0])} bytes")
    elif cmd == "fetch":
        limit = int(_opt(args, "--max", "0"))
        repo = _opt(args, "--repo", "")
        if len(args) < 2 or args[0] not in SOURCES:
            sys.exit(__doc__)
        with open(args[1], "w", encoding="utf-8") as out:
            if args[0] == "medlineplus":
                n = fetch_medlineplus(out, limit)
            elif args[0] == "govuk":
                n = fetch_govuk(out, limit)
            elif args[0] == "openstax":
                n = fetch_openstax(out, limit, repo or "openstax-books")
            else:
                n = fetch_mdn(out, limit, repo or "mdn-content")
        print(f"{args[0]}: {n} pages fetched")
    else:
        sys.exit(__doc__)
