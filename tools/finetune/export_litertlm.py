"""Merges a LoRA adapter into Gemma 4 E2B and converts it to the .litertlm file the app loads.

    python3 export_litertlm.py --adapter adapter/ --out out/ [--base ID] [--recipe NAME] [--dry-run]

1. Loads the FULL model (text decoder, vision and audio encoders) in bf16 and merges the adapter
   into the text decoder. A text-only class would drop the encoders and the photo and voice
   features with them; the script stops if the merged model has no vision or audio tower.
2. Saves the merged checkpoint (safetensors) and converts it with Google's converter
   (litert-torch `export_hf`, read at commit 53ff6bb, 19 Dec 2026), CPU only, about 30 GB of RAM.

The quantisation recipe decides size and speed. Google's own file uses a mixed 2/4/8-bit scheme
from quantisation-aware training (2-bit MLPs in layers 15-34); a merged bf16 model cannot get
that back. The converter's closest recipe is `gemma4_mixed48_b32_octav` (4-bit blockwise weights,
8-bit per-layer projections): expect a bigger, somewhat slower file than today's. Measure it
with bench/models before deciding (docs/research/model-tuning.md, "Conversion").

Needs torch, transformers, peft and litert-torch (requirements-train.txt). Untested end to end
in this repository: the cloud session that wrote it had no GPU and 1.5 GB of free disk.
"""

import argparse
import os
import subprocess
import sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--adapter', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--base', default='google/gemma-4-E2B-it')
    ap.add_argument('--recipe', default='gemma4_mixed48_b32_octav')
    ap.add_argument('--dry-run', action='store_true', help='print the converter command only')
    o = ap.parse_args()
    merged = os.path.join(o.out, 'merged')
    cmd = [sys.executable, '-m', 'litert_torch.generative.export_hf', f'--model={merged}',
           f'--output_dir={os.path.join(o.out, "litertlm")}', f'--quantization_recipe={o.recipe}',
           '--externalize_embedder=True', '--export_vision_encoder=True', '--export_audio_encoder=True']
    if o.dry_run:
        print(' '.join(cmd))
        return

    import torch  # pylint: disable=import-outside-toplevel
    from peft import PeftModel  # pylint: disable=import-outside-toplevel
    from transformers import AutoModelForImageTextToText, AutoProcessor  # pylint: disable=import-outside-toplevel

    full = AutoModelForImageTextToText.from_pretrained(o.base, torch_dtype=torch.bfloat16)
    model = PeftModel.from_pretrained(full, o.adapter).merge_and_unload()
    names = [n for n, _ in model.named_modules()]
    for part in ('vision_tower', 'audio_tower'):
        if not any(part in n for n in names):
            sys.exit(f'merged model has no {part}: the photo or voice features would be lost')
    os.makedirs(merged, exist_ok=True)
    model.save_pretrained(merged, safe_serialization=True)
    AutoProcessor.from_pretrained(o.base).save_pretrained(merged)
    print(' '.join(cmd))
    subprocess.run(cmd, check=True)


if __name__ == '__main__':
    main()
