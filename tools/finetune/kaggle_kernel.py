"""Builds and runs a Kaggle kernel that trains qat_lora.py on the rows given, and fetches the adapter.

    python3 kaggle_kernel.py build --rows app-sorter.jsonl:800,app-fill.jsonl:1500 --out k.py [-- qat_lora args]
    python3 kaggle_kernel.py push  k.py --slug sk-train-1 [--gpu] [--e4b]
    python3 kaggle_kernel.py wait  --slug sk-train-1 --fetch DIR

Kaggle kernels of an account without phone verification get no internet, so everything the
run needs comes with it: the rows (gzip + base64 in the script, each system prompt once),
qat_lora.py's source, and the model from Kaggle Models (Google's own upload of
gemma-4-E2B-it-qat-mobile-transformers; the script checks its config matches). The API is
called on www.kaggle.com with the token from the environment's proxy (no key in any file).

Fill targets are written with the spacing the base model uses on its own ({"a": "b", "c": 1}):
the app's parser reads either, and the model is asked to change as little as it needs to.
"""

import argparse
import base64
import gzip
import json
import os
import random
import subprocess
import sys
import time

API = 'https://www.kaggle.com/api/v1'
HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = {
    'e2b': 'google/gemma-4/transformers/gemma-4-e2b-it-qat-mobile-transformers/2',
    'e4b': 'google/gemma-4/transformers/gemma-4-e4b-it-qat-mobile-transformers/1',
}


def api(method, path, body=None):
    cmd = ['curl', '-sS', '-X', method, '-H', 'Authorization: Bearer KGAT_proxy_injects_the_key',
           '-H', 'Content-Type: application/json', f'{API}/{path}']
    if body is not None:
        cmd += ['--data-binary', '@-']
    out = subprocess.run(cmd, input=json.dumps(body) if body is not None else None,
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def tidy_target(t):
    try:
        v = json.loads(t)
    except ValueError:
        return t
    return json.dumps(v, ensure_ascii=False) if isinstance(v, dict) else t


def build(o, extra):
    rows = []
    for spec in o.rows.split(','):
        path, n = spec.rsplit(':', 1) if ':' in spec else (spec, '0')
        xs = [json.loads(l) for l in open(path, encoding='utf-8') if l.strip()]
        random.Random(o.seed).shuffle(xs)
        rows += xs[:int(n)] if int(n) else xs
    systems, packed = [], []
    index = {}
    for r in rows:
        s = r.get('system') or ''
        if s not in index:
            index[s] = len(systems)
            systems.append(s)
        packed.append({'s': index[s], 'p': r['prompt'], 't': tidy_target(r['target'])})
    blob = base64.b64encode(gzip.compress(json.dumps({'systems': systems, 'rows': packed}).encode())).decode()
    src = open(os.path.join(HERE, 'qat_lora.py'), encoding='utf-8').read()
    model = MODELS[o.model]
    script = f'''# Sidekick fine-tune run, built by tools/finetune/kaggle_kernel.py (no internet needed).
import base64, glob, gzip, json, os, subprocess, sys
DATA = {blob!r}
SRC = {src!r}
d = json.loads(gzip.decompress(base64.b64decode(DATA)))
os.makedirs('/kaggle/working/run', exist_ok=True)
with open('/kaggle/tmp_rows.jsonl', 'w') as f:
    for r in d['rows']:
        f.write(json.dumps({{'system': d['systems'][r['s']], 'prompt': r['p'], 'target': r['t']}}) + '\\n')
open('/kaggle/qat_lora.py', 'w').write(SRC)
base = glob.glob('/kaggle/input/**/config.json', recursive=True)
base = [os.path.dirname(p) for p in base if {model.split('/')[-2]!r} in p][0]
print('base', base, len(d['rows']), 'rows', flush=True)
subprocess.run('nvidia-smi; free -g; nproc', shell=True)
import torch
n = torch.cuda.device_count()
cmd = ([sys.executable, '-m', 'torch.distributed.run', '--nproc_per_node', str(n)] if n > 1 else [sys.executable])
cmd += ['/kaggle/qat_lora.py', '--data', '/kaggle/tmp_rows.jsonl', '--base', base, '--out', '/kaggle/working/run'] + {extra!r}
print(' '.join(cmd), flush=True)
r = subprocess.run(cmd)
sys.exit(r.returncode)
'''
    open(o.out, 'w', encoding='utf-8').write(script)
    print(f'{o.out}: {len(rows)} rows, {len(systems)} system prompts, {len(script) / 1e6:.2f} MB')


def push(o):
    body = {'slug': f'{o.user}/{o.slug}', 'newTitle': o.slug, 'text': open(o.script, encoding='utf-8').read(),
            'language': 'python', 'kernelType': 'script', 'isPrivate': True, 'enableGpu': o.gpu,
            'enableTpu': False, 'enableInternet': False, 'datasetDataSources': [], 'competitionDataSources': [],
            'kernelDataSources': [], 'modelDataSources': [MODELS[o.model]], 'categoryIds': []}
    if o.gpu:
        body['machineShape'] = 'NvidiaTeslaT4'
    print(api('POST', 'kernels/push', body))


def wait(o):
    while True:
        st = api('GET', f'kernels/status?userName={o.user}&kernelSlug={o.slug}')
        print(time.strftime('%H:%M'), st.get('status'), st.get('failureMessage') or '', flush=True)
        if st.get('status') in ('complete', 'error', 'cancelAcknowledged', 'cancelled'):
            break
        time.sleep(o.every)
    out = api('GET', f'kernels/output?userName={o.user}&kernelSlug={o.slug}')
    log = ''.join(e['data'] for e in json.loads(out.get('log') or '[]'))
    if o.fetch:
        os.makedirs(o.fetch, exist_ok=True)
        open(os.path.join(o.fetch, 'kernel.log'), 'w').write(log)
        for f in out.get('files', []):
            dest = os.path.join(o.fetch, os.path.basename(f['fileName']))
            subprocess.run(['curl', '-sSf', '-o', dest, f['url']], check=True)
            print('fetched', dest)
    print('\n'.join(l for l in log.splitlines() if 'step' in l or 'Error' in l or 'error' in l)[-3000:])


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    b = sub.add_parser('build')
    b.add_argument('--rows', required=True, help='file:n,file:n (n=0: all)')
    b.add_argument('--out', required=True)
    b.add_argument('--model', default='e2b', choices=list(MODELS))
    b.add_argument('--seed', type=int, default=7)
    p = sub.add_parser('push')
    p.add_argument('script')
    p.add_argument('--slug', required=True)
    p.add_argument('--gpu', action='store_true')
    p.add_argument('--model', default='e2b', choices=list(MODELS))
    w = sub.add_parser('wait')
    w.add_argument('--slug', required=True)
    w.add_argument('--fetch')
    w.add_argument('--every', type=int, default=120)
    for x in (p, w):
        x.add_argument('--user', default=os.environ.get('KAGGLE_USER', ''))
    argv = sys.argv[1:]
    extra = argv[argv.index('--') + 1:] if '--' in argv else []
    o = ap.parse_args(argv[:argv.index('--')] if '--' in argv else argv)
    {'build': lambda: build(o, extra), 'push': lambda: push(o), 'wait': lambda: wait(o)}[o.cmd]()


if __name__ == '__main__':
    main()
