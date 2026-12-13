#!/usr/bin/env python3
"""The most-read articles of one Wikipedia from Wikimedia's monthly page-view file.

  bzcat pageviews-202611-user.bz2 | python3 scripts/wiki-top-views.py en.wikipedia 200000 > top.tsv

Reads lines "project title page_id access_method monthly_total hourly" (dumps.wikimedia.org,
other/pageview_complete/monthly/), adds up the access methods of each title of [project] and
writes "title<TAB>views", most read first. Pages outside the article namespace (a title with a
colon), the main page and one-off pages of fewer than [MIN_VIEWS] views are left out. Wikimedia's
page-view data is CC0.
"""
import sys

MIN_LINE = 5  # a line below this cannot move a title into a top list
MAIN = {"Main_Page", "-", "Special:Search"}


def top(lines, project, n):
    counts = {}
    for line in lines:
        parts = line.split(" ")
        if len(parts) < 5 or parts[0] != project:
            continue
        try:
            views = int(parts[4])
        except ValueError:
            continue
        title = parts[1]
        if views < MIN_LINE or title in MAIN or ":" in title:
            continue
        counts[title] = counts.get(title, 0) + views
    best = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:n]
    return [(t.replace("_", " "), v) for t, v in best]


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    for title, views in top(sys.stdin, sys.argv[1], int(sys.argv[2])):
        sys.stdout.write(f"{title}\t{views}\n")
