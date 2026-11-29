"""Downloads the model files a bench needs, as the app does (src/engine/models.ts), and checks
each one's SHA-256. The list comes from the app's code (files.ts writes it):

    FILES=llm MANIFEST=$OUT/manifest.json npx jest --ci --testMatch '<rootDir>/bench/llm/files.ts'
    python3 -I bench/llm/fetch.py $OUT/manifest.json MODELS_DIR

A file already there with the right SHA-256 is kept; a .tar.bz2 is unpacked next to it when it
names an unpackedCheck that is missing. A wrong SHA-256 stops with an error (the file is kept as
NAME.bad for a look). Standard library only.
"""
import hashlib, json, os, sys, tarfile, urllib.request

manifest, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


for m in json.load(open(manifest)):
    path = os.path.join(out, m['name'])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path) and sha256(path) == m['sha256']:
        print(f'kept {m["name"]}', flush=True)
    else:
        tmp = path + '.part'
        print(f'downloading {m["name"]}', flush=True)
        req = urllib.request.Request(m['url'], headers={'User-Agent': 'sidekick-bench'})
        with urllib.request.urlopen(req, timeout=60) as r, open(tmp, 'wb') as f:
            while block := r.read(1 << 20):
                f.write(block)
        got = sha256(tmp)
        if got != m['sha256']:
            os.replace(tmp, path + '.bad')
            sys.exit(f'{m["name"]}: SHA-256 {got}, want {m["sha256"]}')
        os.replace(tmp, path)
    check = m.get('unpackedCheck')
    if check and path.endswith('.tar.bz2') and not os.path.exists(os.path.join(out, check)):
        with tarfile.open(path) as t:
            t.extractall(out, filter='data')
        print(f'unpacked {m["name"]}', flush=True)
print('all files checked', flush=True)
