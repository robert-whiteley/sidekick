"""Runs train.py on Modal (one A100 40 GB, bf16). Needs the owner's Modal account (Starter plan: $30
of free compute a month, from search snippets of modal.com/pricing, 21 Dec 2026; A100 40 GB about
$2.10 an hour, L4 about $0.80 but about 3x slower here).

    pip install modal && modal setup          # once, signs in in the browser
    modal run tools/finetune/modal_app.py --data-dir ft-out --epochs 2

Uploads the jsonl files from --data-dir, trains, and writes the adapter to the Modal volume
"sidekick-ft" (download: `modal volume get sidekick-ft adapter ./adapter`). No key is in this
file: a gated dataset's token would be a Modal secret the owner creates by name, never here.
Spending stops at the run's end; the timeout caps one run at 3 GPU hours (at most about $6.30).
The app-format run with 10k sorter rows is about 2 hours on an A100 (docs/research/model-tuning.md).
"""

import os

import modal

app = modal.App('sidekick-finetune')
image = (modal.Image.debian_slim(python_version='3.12')
         .pip_install_from_requirements(os.path.join(os.path.dirname(__file__), 'requirements-train.txt'))
         .add_local_file(os.path.join(os.path.dirname(__file__), 'train.py'), '/root/train.py'))
vol = modal.Volume.from_name('sidekick-ft', create_if_missing=True)


@app.function(image=image, gpu='A100', timeout=3 * 3600, volumes={'/out': vol})
def train(files: dict, epochs: float):
    import subprocess  # pylint: disable=import-outside-toplevel
    paths = []
    for name, text in files.items():
        p = f'/root/{name}'
        with open(p, 'w', encoding='utf-8') as f:
            f.write(text)
        paths.append(p)
    subprocess.run(['python', '/root/train.py', '--data', ','.join(paths), '--out', '/out/adapter',
                    '--epochs', str(epochs)], check=True)
    vol.commit()


@app.local_entrypoint()
def main(data_dir: str = 'ft-out', epochs: float = 2, files: str = 'app-sorter.jsonl,app-fill.jsonl'):
    blobs = {n: open(os.path.join(data_dir, n), encoding='utf-8').read() for n in files.split(',')}
    train.remote(blobs, epochs)
