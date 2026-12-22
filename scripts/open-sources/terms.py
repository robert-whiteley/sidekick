"""Prints the lines about use, licence, keys and rate limits from each open source's own terms page.

Run by .github/workflows/open-sources-smoke.yml (a runner reaches hosts this repo's dev sandboxes do
not); the evidence quoted in docs/research/integrations-strategy.md ("Open reference sources") comes
from its log. Reads public pages only; sends nothing about anyone.
"""
import html, re, sys, urllib.request

PAGES = {
    "Open Food Facts API": "https://openfoodfacts.github.io/openfoodfacts-server/api/",
    "Open Food Facts terms": "https://world.openfoodfacts.org/terms-of-use",
    "Open Food Facts data": "https://world.openfoodfacts.org/data",
    "Open Library API": "https://openlibrary.org/developers/api",
    "Open Library licensing": "https://openlibrary.org/developers/licensing",
    "openFDA auth": "https://open.fda.gov/apis/authentication/",
    "openFDA terms": "https://open.fda.gov/terms/",
    "openFDA license": "https://open.fda.gov/license/",
    "REST Countries": "https://restcountries.com/",
    "REST Countries repo": "https://gitlab.com/restcountries/restcountries/-/raw/master/README.md",
    "REST Countries licence": "https://gitlab.com/restcountries/restcountries/-/raw/master/LICENSE",
    "Free Dictionary API": "https://dictionaryapi.dev/",
    "Free Dictionary README": "https://raw.githubusercontent.com/meetDeveloper/freeDictionaryAPI/master/README.md",
    "Free Dictionary licence": "https://raw.githubusercontent.com/meetDeveloper/freeDictionaryAPI/master/LICENSE",
    "Nominatim policy": "https://operations.osmfoundation.org/policies/nominatim/",
    "Photon": "https://photon.komoot.io/",
    "Photon README": "https://raw.githubusercontent.com/komoot/photon/master/README.md",
    "Overpass commons": "https://dev.overpass-api.de/overpass-doc/en/preface/commons.html",
    "Overpass wiki": "https://wiki.openstreetmap.org/wiki/Overpass_API",
    "OSM copyright": "https://www.openstreetmap.org/copyright",
    # Public Overpass instances: the wiki's own source (it keeps each instance's endpoint URL and
    # policy on one line), and the instances' own pages (places feature, ADR 19).
    "Overpass wiki source": "https://wiki.openstreetmap.org/w/index.php?title=Overpass_API&action=raw",
    "Private.coffee Overpass": "https://overpass.private.coffee/",
    "Private.coffee": "https://private.coffee/",
    "Private.coffee terms": "https://private.coffee/terms",
    "Private.coffee privacy": "https://private.coffee/privacy",
    "Dresel Overpass": "https://ovp.dresel.systems/",
    "Dresel FAQ": "https://ovp.dresel.systems/faq",
    "OSM attribution guidelines": "https://osmfoundation.org/wiki/Licence/Attribution_Guidelines",
    "Hacker News API README": "https://raw.githubusercontent.com/HackerNews/API/master/README.md",
    "Hacker News legal": "https://www.ycombinator.com/legal/",
    # Not a source: checked for the owner's question whether the app may read Google's results.
    "Google terms": "https://policies.google.com/terms?hl=en",
    "Google robots.txt": "https://www.google.com/robots.txt",
    "Google Custom Search JSON API": "https://developers.google.com/custom-search/v1/overview",
}
# Printed whole: the instance's own page is short and its rules matter word for word (ADR 19).
FULL = {"Private.coffee Overpass", "Dresel Overpass", "Dresel FAQ"}
KEY = re.compile(
    r"licen[cs]|terms|commercial|rate|limit|per (minute|second|day|hour)|user.?agent|api key|"
    r"apikey|attribut|odbl|cc0|public domain|creative commons|heavy|bulk|scrap|app\b|apps\b|"
    r"autocomplete|fair|abuse|block|ban\b|free|permission|agree|restrict|redistribut|"
    r"interpreter|operated|policy|parallel|log|privacy|personal|ip address",
    re.I,
)
UA = "SidekickTermsCheck/1.0 (+https://github.com/robert-whiteley/sidekick)"


def text_of(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    raw = urllib.request.urlopen(req, timeout=40).read().decode("utf-8", "replace")
    raw = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", raw)
    raw = re.sub(r"(?i)<(br|/p|/li|/h\d|/div|/tr|/td)[^>]*>", "\n", raw)
    raw = html.unescape(re.sub(r"<[^>]+>", " ", raw))
    return [re.sub(r"[ \t]+", " ", l).strip() for l in raw.splitlines() if l.strip()]


only = set(sys.argv[1:])
for name, url in PAGES.items():
    if only and name not in only:
        continue
    print(f"\n===== {name}: {url}")
    try:
        lines = text_of(url)
    except Exception as e:  # noqa: BLE001
        print(f"  FETCH FAILED: {e}")
        continue
    if name.endswith("robots.txt"):
        agent = ""
        for l in lines:
            if l.lower().startswith("user-agent"):
                agent = l
            if agent == "User-agent: *" and re.match(r"(?i)(dis)?allow: /search\b", l):
                print("  |", agent, "->", l)
        continue
    if name in FULL:
        for l in lines[:220]:
            print("  |", l[:600])
        continue
    hits = [l for l in lines if (KEY.search(l) or re.search(r"automat|robot|crawl", l, re.I)) and 12 < len(l) < 700]
    for l in hits[: 120 if "Overpass" in name else 45]:
        print("  |", l)
