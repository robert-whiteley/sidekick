"""Puts the parts of one bench together (run.sh with PART=k/n writes one replies.json each):

    python3 -I bench/llm/merge.py OUT_DIR PART_DIR [PART_DIR ...]

OUT_DIR/replies.json gets every part's replies. A reply two parts both hold stops with an error
(the parts never share a case). The vision bench's times.json and photo list are put together
too. The merged replies are then scored by run.sh with "-" for the
model, by the same code as a run that asked everything itself; it stops if a reply is missing.
Standard library only.
"""
import json, os, sys

out, parts = sys.argv[1], sys.argv[2:]
if not parts:
    sys.exit('usage: merge.py OUT_DIR PART_DIR [PART_DIR ...]')
merged = {}


def read(d, name):
    path = os.path.join(d, name)
    return json.load(open(path)) if os.path.exists(path) else {}


for d in parts:
    replies = read(d, 'replies.json')
    both = sorted(set(replies) & set(merged))
    if both:
        sys.exit(f'{d}: {len(both)} replies are in another part too ({both[0]})')
    merged.update(replies)
    print(f'{d}: {len(replies)} replies')
os.makedirs(out, exist_ok=True)
with open(os.path.join(out, 'replies.json'), 'w') as f:
    json.dump(merged, f, ensure_ascii=False)
# The vision bench: each prompt's seconds, and the list of its made-up photos (the same in every part).
times = {}
for d in parts:
    times.update(read(d, 'times.json'))
    cases = os.path.join(d, 'vision-cases.json')
    if os.path.exists(cases) and not os.path.exists(os.path.join(out, 'vision-cases.json')):
        with open(cases) as src, open(os.path.join(out, 'vision-cases.json'), 'w') as dst:
            dst.write(src.read())
if times:
    with open(os.path.join(out, 'times.json'), 'w') as f:
        json.dump(times, f)
# The homes bench: each part's scored rows (homes.ts says why the cases are not run again).
rows = [r for d in parts for r in read(d, 'rows.json') or []]
if rows:
    with open(os.path.join(out, 'rows.json'), 'w') as f:
        json.dump(rows, f, ensure_ascii=False)
print(f'{len(merged)} replies from {len(parts)} parts')
