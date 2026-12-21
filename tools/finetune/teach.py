"""Rewords the template requests with an open-weight teacher, keeping the labels fixed.

The teacher only rewrites how a request is said (casual, spoken, short, misspelt, another
language). It never decides the label or the arguments: those come from synth.py, and a rewording
is kept only if every argument value that was in the original request is still in it, word for
word (case-insensitive), so "Text Priya running late" cannot become a message to someone else.

Teacher: Gemma 4 (Apache-2.0, no restriction on training with its outputs), by default
google/gemma-4-E4B-it, which fits a free Kaggle T4; google/gemma-4-26B-A4B-it is better if the
GPU has the memory. Never a model whose terms forbid training on its outputs (Claude, OpenAI).

    python3 teach.py CLEAN.jsonl OUT.jsonl [--teacher ID] [--n 4] [--languages es,fr,de]

Then run leak_guard.py again on OUT.jsonl: a rewording can land near a bench sentence.
Needs a GPU, torch and transformers (requirements-train.txt). Not run in this repository's CI.
"""

import argparse
import json
import re

STYLES = [
    'casual, as typed quickly on a phone, lower case, maybe no punctuation',
    'as said out loud to a voice assistant, with a filler word',
    'very short, a few words',
    'polite and a little longer',
    'with one small typo',
]


def anchors(row):
    """The argument values that the original request says word for word: they must survive."""
    out = []
    for v in (row.get('args') or {}).values():
        if isinstance(v, (str, int, float)) and not isinstance(v, bool):
            s = str(v)
            if s.lower() in row['q'].lower():
                out.append(s)
    return out


def keeps(new, row):
    low = new.lower()
    return all(a.lower() in low for a in anchors(row)) and 3 <= len(new) <= 300


def prompt_for(q, style, lang):
    where = f' Write it in {lang}, but keep names, places and numbers exactly as given.' if lang else ''
    return (f'Rewrite this request to a phone assistant so it means exactly the same, {style}.{where} '
            'Keep every name, place, number, time and quoted text exactly as written. '
            f'Reply with the rewritten request only.\n\nRequest: {q}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('inp')
    ap.add_argument('out')
    ap.add_argument('--teacher', default='google/gemma-4-E4B-it')
    ap.add_argument('--n', type=int, default=4, help='rewordings per row')
    ap.add_argument('--languages', default='', help='comma list; one row in N is asked in one of them')
    ap.add_argument('--batch', type=int, default=16)
    o = ap.parse_args()

    import torch  # pylint: disable=import-outside-toplevel
    from transformers import AutoModelForCausalLM, AutoTokenizer  # pylint: disable=import-outside-toplevel

    tok = AutoTokenizer.from_pretrained(o.teacher)
    tok.padding_side = 'left'
    model = AutoModelForCausalLM.from_pretrained(o.teacher, torch_dtype=torch.float16, device_map='auto')
    langs = [x for x in o.languages.split(',') if x]
    rows = [json.loads(l) for l in open(o.inp, encoding='utf-8')]
    jobs = []
    for i, r in enumerate(rows):
        for k in range(o.n):
            lang = langs[(i + k) % len(langs)] if langs and (i + k) % 3 == 0 else ''
            jobs.append((r, prompt_for(r['q'], STYLES[(i + k) % len(STYLES)], lang), lang))
    kept = dropped = 0
    with open(o.out, 'w', encoding='utf-8') as f:
        for b in range(0, len(jobs), o.batch):
            part = jobs[b:b + o.batch]
            texts = [tok.apply_chat_template([{'role': 'user', 'content': p}], tokenize=False,
                                             add_generation_prompt=True) for _, p, _ in part]
            enc = tok(texts, return_tensors='pt', padding=True).to(model.device)
            with torch.no_grad():
                gen = model.generate(**enc, max_new_tokens=80, do_sample=True, temperature=0.9, top_p=0.95)
            for (r, _, lang), g in zip(part, gen):
                new = tok.decode(g[enc['input_ids'].shape[1]:], skip_special_tokens=True).strip()
                new = re.sub(r'^(request|rewritten request)\s*:\s*', '', new, flags=re.I).strip().strip('"')
                if new.lower() == r['q'].lower() or not keeps(new, r):
                    dropped += 1
                    continue
                kept += 1
                f.write(json.dumps({**r, 'id': f"{r['id']}-t{kept}", 'q': new, 'teacher': o.teacher,
                                    'lang': lang or 'en'}, ensure_ascii=False) + '\n')
    print(f'kept {kept}, dropped {dropped} (meaning or values not kept)')


if __name__ == '__main__':
    main()
