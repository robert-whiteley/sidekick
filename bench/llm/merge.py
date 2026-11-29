"""Puts the parts of one bench together (run.sh with PART=k/n writes one replies.json each):

    python3 -I bench/llm/merge.py OUT_DIR PART_DIR [PART_DIR ...]

OUT_DIR/replies.json gets every part's replies. A reply two parts both hold stops with an error
(the parts never share a case). The merged replies are then scored by run.sh with "-" for the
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
print(f'{len(merged)} replies from {len(parts)} parts')
