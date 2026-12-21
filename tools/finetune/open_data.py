"""Open function-calling datasets, turned into the one-pass format (render.ts, merged.jsonl).

Only data whose licence allows commercial use AND whose makers do not say it was written by a
model whose terms forbid training on its outputs. Licences were read on huggingface.co on
21 Dec 2026 (the dataset API's licence tag and the card); check again before a release, since a
card can change. CC BY 4.0 needs attribution: a model trained on those rows ships with a line in
THIRD_PARTY_NOTICES.md naming each dataset.

    python3 -I open_data.py OUT_DIR [--only mobile_actions,when2call] [--limit N]

Downloads with the standard library from huggingface.co. A gated dataset (xLAM) needs a Hugging
Face token in HF_TOKEN (read from the environment only, never written anywhere); without one it
is skipped with a note. Writes OUT_DIR/open-<name>.jsonl ({id, system, prompt, target}) and
OUT_DIR/open-manifest.json (name, licence, rows, source URL, attribution line).
"""

import argparse
import json
import os
import random
import sys
import urllib.request

HF = 'https://huggingface.co/datasets'

# name: (repo, file, licence, use, note). use False: listed so nobody adds it without reading why.
SOURCES = {
    'mobile_actions': ('google/mobile-actions', 'dataset.jsonl', 'CC-BY-4.0', True,
                       'Google. Android actions (calendar, email, torch, contacts, maps) for '
                       'FunctionGemma; closest to Sidekick. Train split only (metadata == train).'),
    'when2call': ('nvidia/When2Call', 'train/when2call_train_sft.jsonl', 'CC-BY-4.0', True,
                  'NVIDIA, "ready for commercial use". When to call, ask back, or say it cannot: '
                  'the honest-limits part. 15,000 rows.'),
    'xlam': ('Salesforce/xlam-function-calling-60k', 'xlam_function_calling_60k.json', 'CC-BY-4.0', True,
             'Salesforce APIGen. Gated (accept on the site, then HF_TOKEN). Generic APIs, checked by '
             'execution; good for argument filling.'),
    'xlam_irrelevance': ('MadeAgents/xlam-irrelevance-7.5k', 'xlam-function-calling-irrelevance-7.5k.json',
                         'CC-BY-4.0', True, 'Hammer: xLAM rows with the right tool removed (no tool fits).'),
    'toolace': ('Team-ACE/ToolACE', 'data.json', 'Apache-2.0', False,
                'Licence fine, but the card does not say which models wrote the dialogs. Off until '
                'the paper\'s generator is checked.'),
    'glaive_v2': ('glaiveai/glaive-function-calling-v2', 'glaive-function-calling-v2.json', 'Apache-2.0', False,
                  'Licence fine; the card says nothing of how it was made. Off.'),
    'hermes': ('NousResearch/hermes-function-calling-v1', 'func-calling-singleturn.json', 'Apache-2.0', False,
               'Licence fine; synthetic, generator not named on the card; includes a Glaive subset. Off.'),
    'tinyagent': ('squeeze-ai-lab/TinyAgent-dataset', '', 'MIT', False,
                  'Card: instructions from GPT-3.5-Turbo, plans from GPT-4-Turbo. Off (OpenAI output terms).'),
    'oasst1': ('OpenAssistant/oasst1', '', 'Apache-2.0', False,
               'Human-written chat. Not tool data: for replay rows that keep chat quality when a tuned '
               'model also answers (step 3 of the plan only).'),
}


def fetch(repo, path, dest):
    url = f'{HF}/{repo}/resolve/main/{path}'
    req = urllib.request.Request(url)
    tok = os.environ.get('HF_TOKEN')
    if tok:
        req.add_header('Authorization', f'Bearer {tok}')
    with urllib.request.urlopen(req, timeout=300) as r, open(dest, 'wb') as f:
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
    return url


def tool_line(t):
    """name(arg, arg?) for one tool in OpenAI-style or plain JSON-schema form."""
    f = t.get('function', t)
    props = (f.get('parameters') or {}).get('properties') or {}
    req = set((f.get('parameters') or {}).get('required') or [])
    args = ','.join(k if k in req else f'{k}?' for k in props)
    return f"{f['name']}({args}): {(f.get('description') or '').strip()[:160]}"


def system_for(tools):
    return ('You route a request to a phone assistant. Reply with one line: answer; or a tool '
            'name and a JSON object of its arguments said or implied by the request.\n' +
            '\n'.join(tool_line(t) for t in tools))


def target_for(calls):
    if not calls:
        return 'answer'
    c = calls[0].get('function', calls[0])
    args = c.get('arguments', {})
    if isinstance(args, str):
        args = json.loads(args or '{}')
    return f"{c['name']} {json.dumps(args, ensure_ascii=False)}"


def rows_mobile_actions(path):
    for i, line in enumerate(open(path, encoding='utf-8')):
        d = json.loads(line)
        if d.get('metadata') != 'train':
            continue
        user = next((m['content'] for m in d['messages'] if m['role'] == 'user'), None)
        asst = next((m for m in d['messages'] if m['role'] == 'assistant'), {})
        if user and asst.get('tool_calls'):
            yield f'ma-{i}', system_for(d['tools']), user, target_for(asst['tool_calls'][:1])


def rows_when2call(path):
    for i, line in enumerate(open(path, encoding='utf-8')):
        d = json.loads(line)
        tools = [json.loads(t) if isinstance(t, str) else t for t in d['tools']]
        msgs = d['messages']
        user = next((m['content'] for m in msgs if m['role'] == 'user'), None)
        asst = next((m for m in msgs if m['role'] == 'assistant'), {})
        if not user:
            continue
        if asst.get('tool_calls'):
            yield f'w2c-{i}', system_for(tools), user, target_for(asst['tool_calls'])
        elif asst.get('content'):
            # A reply in words: no tool fits, or a question back. Trained as "answer".
            yield f'w2c-{i}', system_for(tools), user, 'answer'


def rows_xlam(path, prefix):
    for i, d in enumerate(json.load(open(path, encoding='utf-8'))):
        tools = json.loads(d['tools']) if isinstance(d['tools'], str) else d['tools']
        ans = json.loads(d['answers']) if isinstance(d['answers'], str) else d['answers']
        if len(ans) > 1:
            continue  # several calls at once: Sidekick splits those before this pass (multi.ts)
        yield f'{prefix}-{i}', system_for(tools), d['query'], target_for(ans)


READERS = {'mobile_actions': rows_mobile_actions, 'when2call': rows_when2call,
           'xlam': lambda p: rows_xlam(p, 'xl'), 'xlam_irrelevance': lambda p: rows_xlam(p, 'xi')}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--only', default='mobile_actions,when2call,xlam,xlam_irrelevance')
    ap.add_argument('--limit', type=int, default=0, help='at most N rows per dataset (sampled)')
    ap.add_argument('--seed', type=int, default=7)
    o = ap.parse_args()
    os.makedirs(o.out, exist_ok=True)
    manifest = []
    for name in o.only.split(','):
        repo, path, lic, use, note = SOURCES[name]
        if not use or name not in READERS:
            print(f'skip {name}: {note}', file=sys.stderr)
            continue
        raw = os.path.join(o.out, f'raw-{name}{os.path.splitext(path)[1]}')
        try:
            url = fetch(repo, path, raw) if not os.path.exists(raw) else f'{HF}/{repo}/resolve/main/{path}'
        except Exception as e:  # gated without a token, or offline
            print(f'skip {name}: {type(e).__name__} {e}', file=sys.stderr)
            continue
        rows = list(READERS[name](raw))
        if o.limit and len(rows) > o.limit:
            rows = random.Random(o.seed).sample(rows, o.limit)
        with open(os.path.join(o.out, f'open-{name}.jsonl'), 'w', encoding='utf-8') as f:
            for rid, system, prompt, target in rows:
                f.write(json.dumps({'id': rid, 'system': system, 'prompt': prompt, 'target': target},
                                   ensure_ascii=False) + '\n')
        manifest.append({'name': name, 'repo': repo, 'licence': lic, 'rows': len(rows), 'url': url,
                         'attribution': f'{repo} on Hugging Face, {lic}', 'note': note})
        print(f'{name}: {len(rows)} rows ({lic})')
    json.dump(manifest, open(os.path.join(o.out, 'open-manifest.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
