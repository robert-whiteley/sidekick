#!/usr/bin/env python3
"""Builds the offline dictionary pack: the English entries of English Wiktionary (definitions,
pronunciation, origin, synonyms) in one SQLite file with a full-text index, which the app
downloads on request and searches on the phone (src/engine/knowledge-packs.ts).

  python3 scripts/build-wiktionary-pack.py <pages-articles.xml[.bz2]> <out.sqlite> [snapshot]

Input: Wiktionary's own dump (https://dumps.wikimedia.org/enwiktionary/latest/, the file
enwiktionary-latest-pages-articles.xml.bz2). Only the "English" section of each page is read, by
a small parser of our own (no third-party extractor). The text is Wiktionary's, CC BY-SA 4.0
(the pages are dual-licensed with the GFDL; the pack takes CC BY-SA 4.0): the file is under the
same licence and says so in its "about" table; the app shows source and licence with every
entry. Run by .github/workflows/wiktionary-pack.yml; tested by
__tests__/knowledge-pack-build-test.ts.
"""
import bz2
import os
import re
import sqlite3
import sys
import xml.etree.ElementTree as ET

SOURCE = "Wiktionary, en.wiktionary.org"
LICENCE = "CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)"
MAX_SENSES = 6  # per part of speech
MAX_CHARS = 1500
POS = {
    "noun", "verb", "adjective", "adverb", "pronoun", "preposition", "conjunction", "interjection",
    "determiner", "numeral", "article", "particle", "proper noun", "phrase", "contraction",
    "prefix", "suffix", "infix", "letter", "symbol", "abbreviation", "initialism", "acronym",
    "postposition", "proverb", "idiom", "number", "cardinal numeral", "ordinal numeral",
}

_COMMENT = re.compile(r"<!--.*?-->", re.S)
_REF = re.compile(r"<ref[^>]*?/>|<ref[^>]*>.*?</ref>", re.S)
_TAG = re.compile(r"</?[a-zA-Z][^>]*>")
_TEMPLATE = re.compile(r"\{\{([^{}]*)\}\}")
_LINK = re.compile(r"\[\[([^\[\]]*)\]\]")
_EXT = re.compile(r"\[(?:https?://|//)\S+(?:\s+([^\]]*))?\]")
_LANG = re.compile(r"^[a-z]{2,3}(-[a-z]+)?$")


def _args(body):
    parts = body.split("|")
    name = parts[0].strip().lower()
    pos = [p.strip() for p in parts[1:] if "=" not in p]
    return name, pos


# Short names of the "form of" templates, spelled out, so that no abbreviation reaches the text.
FORM_ALIASES = {
    "spast of": "simple past tense of", "past of": "past tense of", "ppast of": "past participle of",
    "pastpart of": "past participle of", "past part of": "past participle of", "pp of": "past participle of",
    "pres part of": "present participle of", "presp of": "present participle of",
    "ing form of": "present participle of", "ed form of": "simple past and past participle of",
    "ing-form of": "present participle of", "ed-form of": "simple past and past participle of", "s-form of": "third-person singular present of",
    "3sg of": "third-person singular present of", "s form of": "third-person singular present of",
    "plural of": "plural of", "pl of": "plural of", "alt form": "alternative form of",
    "alt form of": "alternative form of", "alt of": "alternative form of", "alt spelling": "alternative spelling of",
    "alt sp": "alternative spelling of", "obs sp": "obsolete spelling of", "sup of": "superlative of",
    "comp of": "comparative of", "dim of": "diminutive of", "aug of": "augmentative of",
    "gerund of": "gerund of", "abbrev of": "abbreviation of", "abbr of": "abbreviation of",
    "init of": "initialism of", "acro of": "acronym of", "short for": "short for", "clipping of": "clipping of",
    "syn of": "synonym of", "init  of": "initialism of", "syn  of": "synonym of", "abbr  of": "abbreviation of",
    "alt sp of": "alternative spelling of", "alt spelling of": "alternative spelling of",
    "alt case of": "alternative letter-case form of", "alt case form of": "alternative letter-case form of",
    "alternative case form of": "alternative letter-case form of", "alternative  case form of": "alternative letter-case form of",
    "obs form of": "obsolete form of", "obs sp of": "obsolete spelling of", "contr of": "contraction of",
    "missp of": "misspelling of", "dmissp of": "deliberate misspelling of", "clip of": "clipping of",
    "ellip of": "ellipsis of", "dial form of": "dialectal form of", "rare sp of": "rare spelling of",
}


TAGS = {
    "1": "first-person", "2": "second-person", "3": "third-person", "s": "singular", "sg": "singular",
    "p": "plural", "pl": "plural", "pres": "present", "past": "past", "pret": "preterite", "fut": "future",
    "ind": "indicative", "subj": "subjunctive", "imp": "imperative", "inf": "infinitive",
    "part": "participle", "ptcp": "participle", "pasv": "passive", "act": "active", "m": "masculine",
    "f": "feminine", "n": "neuter", "nom": "nominative", "acc": "accusative", "gen": "genitive",
    "dat": "dative", "voc": "vocative", "abl": "ablative", "loc": "locative", "ins": "instrumental",
    "spast": "simple past", "ppast": "past participle", "pp": "past participle", "ed-form": "simple past and past participle",
    "ing-form": "present participle", "s-form": "third-person singular present", "sub": "subjunctive",
    "cond": "conditional", "pot": "potential", "opt": "optative", "pass": "passive", "imperf": "imperfect",
    "perf": "perfect", "plup": "pluperfect", "aor": "aorist", "def": "definite", "indef": "indefinite",
    "c": "common-gender", "diminutive": "diminutive", "pres-part": "present participle", "past-part": "past participle",
    "comd": "comparative", "supd": "superlative", "comp": "comparative", "sup": "superlative",
}


FORM_WORDS = set("""of and or the a plural past present future tense participle simple third person singular
first second form forms spelling spellings alternative obsolete archaic dated rare informal eye dialect
dialectal nonstandard misspelling comparative superlative diminutive augmentative abbreviation initialism
acronym contraction clipping gerund feminine masculine neuter uncommon standard pronunciation short synonym
letter name verb noun adjective adverb genitive possessive attributive imperative infinitive indicative
subjunctive passive active continuous perfect progressive agent combining reduplication elongated
alternate variant common misconstruction nonstandard euphemistic ellipsis clipped compound apheretic syncopic apocopic case letter equivalent female male former deliberate less typography early modern minced oath spoonerism eggcorn censored feminist syllabic pseudo pron dialectal definite indefinite conditional potential optative imperfect pluperfect aorist vocative ablative locative instrumental nominative accusative dative comparative superlative""".split())


def _labels(words):
    """The words of a {{lb}} as "(a, b; c)": "," and ";" join as written, "_" joins with a space,
    and "and" or "or" join as words. Stray joiners never double up."""
    out, glue = "", ", "
    for w in words:
        w = w.strip()
        if not w or w.startswith("&") or w.startswith("="):
            continue
        if w in (",", ";", ":"):
            out = out.rstrip(",; ") + w
            glue = " "
        elif w == "_":
            glue = " "
        elif w in ("and", "or", "also", "especially", "chiefly", "usually", "now", "often", "sometimes", "mainly"):
            out += (" " if out else "") + w
            glue = " "
        else:
            out += (glue if out else "") + w
            glue = ", "
    return f"({out}) " if out else ""


SEEN_TEMPLATES = {}


def _template(m):
    name, a = _args(m.group(1))
    if name == ",":
        return ","
    SEEN_TEMPLATES[name] = SEEN_TEMPLATES.get(name, 0) + 1
    # Short names of the "form of" templates, spelled out before anything else reads the name.
    if name.startswith("en-") and name.endswith(" of"):
        name = name[3:]
    name = FORM_ALIASES.get(name, name)
    g = re.match(r"^([a-z]+)-form of$", name)
    if g:
        name = f"{g.group(1)} form of"
    if name in ("lb", "lbl", "label", "lb-lite"):
        return _labels(a[1:])
    if name in ("q", "qual", "qualifier", "qf", "i", "sense", "gloss", "gl", "s"):
        words = [w for w in a if w]
        return f"({', '.join(words)}) " if words else ""
    if name in ("non-gloss definition", "n-g", "ngd", "non-gloss", "def-uncertain"):
        return a[0] if a else ""
    if name in ("l", "link", "m", "mention", "m-self", "l-self", "ll", "vern", "cog", "cognate"):
        rest = a[1:] if a and _LANG.match(a[0]) else a
        # {{l|en|word|alt}}: the displayed text is the 3rd positional when given
        shown = rest[2] if len(rest) > 2 and rest[2] else (rest[0] if rest else "")
        return shown
    if name in ("inh", "inherited", "der", "derived", "bor", "borrowed", "lbor", "slbor", "cal", "calque", "clq"):
        return a[2] if len(a) > 2 else ""
    if name in ("af", "affix", "compound", "com", "prefix", "suffix", "confix", "surf", "surface analysis"):
        return " + ".join(x for x in a[1:] if x)
    if name in ("w", "pedia", "wikipedia"):
        return a[1] if len(a) > 1 and a[1] else (a[0] if a else "")
    if name == "inflection of" or name == "infl of":
        lemma = a[1] if len(a) > 1 and a[0] and _LANG.match(a[0]) else (a[0] if a else "")
        if len(a) > 2 and _LANG.match(a[0]):
            lemma = a[1]
        tags = [TAGS.get(t, t) for t in a[3:] if t and t not in (";", "_")]
        # A tag that is neither known nor a plain word ("spast", "ed-form" were such) would show
        # as a fragment: the entry then says only that it is an inflected form.
        if tags and all(t in FORM_WORDS or t in TAGS.values() or t.replace("-", " ") in TAGS.values() for t in tags):
            return f"{' '.join(tags)} of {lemma}"
        return f"inflected form of {lemma}"
    if name.endswith(" of") and a:
        word = (a[1] if len(a) > 1 and _LANG.match(a[0]) else a[0]).replace(",", ", ")
        # Only a name made of whole words is shown as it is; any other short name ("spast of")
        # reads as the plain "form of", never as a fragment.
        if all(w in FORM_WORDS for w in re.split(r"[ -]", name)):
            return f"{name} {word}"
        return f"form of {word}"
    if name in ("abbreviation of", "initialism of", "acronym of", "alternative form of"):
        return ""
    if name in ("senseid", "sid", "ux", "uxi", "usex", "quote", "quote-book", "quote-web", "syn", "ant",
                "head", "en-noun", "en-verb", "en-adj", "en-adv", "pron"):
        return ""
    return ""


def clean(text):
    """Wikitext to plain text: templates, links, markup and references removed or flattened."""
    text = _COMMENT.sub("", text)
    text = _REF.sub("", text)
    for _ in range(8):  # innermost template first
        new = _TEMPLATE.sub(_template, text)
        if new == text:
            break
        text = new
    text = _LINK.sub(lambda m: m.group(1).split("|")[-1] if not m.group(1).lower().startswith(("category:", "file:", "image:")) else "", text)
    text = _EXT.sub(lambda m: m.group(1) or "", text)
    text = _TAG.sub("", text)
    text = text.replace("'''", "").replace("''", "")
    text = re.sub(r"\{\{|\}\}", "", text)
    return tidy(text)


def tidy(text):
    """Punctuation left over where templates were removed: empty brackets, doubled commas, a comma
    before a closing bracket or after an opening one, a gloss that starts with a comma."""
    text = re.sub(r"\s+", " ", text).strip()
    for _ in range(3):
        text = re.sub(r"\(\s*[,;:.\s]*\)", "", text)
        text = re.sub(r"\(\s*[,;:]\s*", "(", text)
        text = re.sub(r"\s*[,;]\s*\)", ")", text)
        text = re.sub(r"([,;])(\s*[,;])+", r"\1", text)
        text = re.sub(r"\s+([,;.:)])", r"\1", text)
        text = re.sub(r"\(\s+", "(", text)
        text = re.sub(r"[,;]\s*([.!?])", r"\1", text)
    text = re.sub(r"^[\s,;:.\-–]+", "", text)
    return re.sub(r"\s+", " ", text).strip()


def has_words(text):
    """A definition needs at least two letters in a row: "." or "(1) ." is nothing."""
    return bool(re.search(r"[^\W\d_]{2}", text))


def english_section(wikitext):
    m = re.search(r"(?m)^==\s*English\s*==\s*$", wikitext)
    if not m:
        return None
    rest = wikitext[m.end():]
    end = re.search(r"(?m)^==[^=].*$", rest)
    return rest[: end.start()] if end else rest


def parse(wikitext):
    """{'ipa': str, 'etymology': str, 'senses': [(pos, [definitions])], 'synonyms': [str]} or None."""
    sec = english_section(wikitext)
    if sec is None:
        return None
    ipa, etym, senses, syns = "", "", [], []
    heading = ""
    pos_defs = None
    for line in sec.split("\n"):
        h = re.match(r"^(={3,6})\s*(.*?)\s*\1\s*$", line)
        if h:
            heading = re.sub(r"\s*\d+$", "", h.group(2)).lower()
            pos_defs = None
            if heading in POS:
                pos_defs = []
                senses.append((heading, pos_defs))
            continue
        if heading.startswith("pronunciation") and not ipa:
            m = re.search(r"\{\{IPA\|[a-z-]+\|([^}]*)\}\}", line)
            if m:
                first = next((p for p in m.group(1).split("|") if p.startswith(("/", "["))), "")
                ipa = first
        elif heading.startswith("etymology") and not etym and line.strip() and not line.startswith(("=", "*", "#")):
            etym = clean(line)
        elif heading == "synonyms" and line.startswith("*"):
            for m in re.finditer(r"\{\{(?:l|link|m)\|[a-z-]+\|([^|}]+)", line):
                if m.group(1) not in syns:
                    syns.append(m.group(1))
        elif pos_defs is not None and re.match(r"^#(?![:*#])", line):
            d = clean(line[1:])
            if has_words(d) and len(pos_defs) < MAX_SENSES:
                pos_defs.append(d)
    senses = [(p, d) for p, d in senses if d]
    if not senses:
        return None
    return {"ipa": ipa, "etymology": etym, "senses": senses, "synonyms": syns[:8]}


def render(e):
    """The entry as the phone shows and the model reads it."""
    out = []
    if e["ipa"]:
        out.append(f"Pronunciation: {e['ipa']}")
    for pos, defs in e["senses"]:
        out.append(f"{pos}: " + " ".join(f"({i}) {d}" for i, d in enumerate(defs, 1)))
    if e["synonyms"]:
        out.append("Synonyms: " + ", ".join(e["synonyms"]))
    if e["etymology"]:
        out.append("Origin: " + e["etymology"][:300])
    text = "\n".join(out)
    return text if len(text) <= MAX_CHARS else text[:MAX_CHARS].rsplit(" ", 1)[0] + "…"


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


def build(src, dest, snapshot=""):
    if os.path.exists(dest):
        os.remove(dest)
    db = sqlite3.connect(dest)
    db.executescript(
        """
        PRAGMA journal_mode = OFF;
        PRAGMA synchronous = OFF;
        CREATE TABLE entry (id INTEGER PRIMARY KEY, word TEXT NOT NULL, lower TEXT NOT NULL, text TEXT NOT NULL);
        CREATE INDEX entry_lower ON entry (lower);
        CREATE VIRTUAL TABLE find USING fts5 (
          word, text, content = 'entry', content_rowid = 'id',
          tokenize = 'porter unicode61 remove_diacritics 2', detail = column, columnsize = 0
        );
        CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        """
    )
    n = 0
    show = set(filter(None, os.environ.get("SHOW_PAGES", "").split(",")))
    for title, wikitext in pages(src):
        if title in show:  # a check of the real wikitext of a few pages
            sec = english_section(wikitext) or ""
            print(f"show {title!r}:", [l for l in sec.split("\n") if l.startswith("#")][:8], file=sys.stderr, flush=True)
        e = parse(wikitext)
        if e is None:
            continue
        n += 1
        text = render(e)
        db.execute("INSERT INTO entry (id, word, lower, text) VALUES (?, ?, ?, ?)", (n, title, title.lower(), text))
        db.execute("INSERT INTO find (rowid, word, text) VALUES (?, ?, ?)", (n, title, text))
    about = {
        "source": SOURCE,
        "licence": LICENCE,
        "snapshot": snapshot,
        "entries": str(n),
        "changes": "Only the English entries are kept, as short plain text: definitions, pronunciation, synonyms and the start of the origin.",
        "base_url": "https://en.wiktionary.org/wiki/",
    }
    top = sorted(SEEN_TEMPLATES.items(), key=lambda kv: -kv[1])
    print("templates in definitions (name: count), the most used 60:",
          "; ".join(f"{k}: {v}" for k, v in top[:60]), file=sys.stderr)
    print("templates ending in ' of' with an unknown word in the name:",
          [k for k, _ in top if k.endswith(" of") and not all(w in FORM_WORDS for w in re.split(r"[ -]", k))][:60], file=sys.stderr)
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
    print(f"{count} entries, {os.path.getsize(sys.argv[2])} bytes")
