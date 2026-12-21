"""LoRA fine-tune of Gemma 4 E2B on Sidekick's task format (render.ts / open_data.py rows).

    python3 train.py --data app-sorter.jsonl,app-fill.jsonl --out adapter/ [--base ID] [--epochs 2]

Rows are {id, system, prompt, target}. Each becomes a chat (system, user, model) and only the
model's reply is trained (the prompt is context, not a target). The text decoder's attention and
MLP projections get a rank-16 adapter; the vision and audio encoders and the embeddings are left
alone, so photos and speech behave as before.

Base: google/gemma-4-E2B-it (Apache-2.0). --base google/gemma-4-E2B-it-qat-q4_0-unquantized
trains on Google's quantisation-aware weights instead, which should survive the conversion to
4-bit better (docs/research/model-tuning.md, "Conversion").

Where it runs (no paid GPU needed for a first run):
  * Modal, A100 or L4 (bf16): `modal run tools/finetune/modal_app.py` (free Starter credit,
    about $2-5 a run).
  * Kaggle, 2x T4 (no bf16): --fp16 --qlora. Gemma has overflowed in fp16 before; if the loss
    goes to nan, use Modal or Unsloth's Gemma fp16 patches.

Writes the adapter (PEFT) to --out. Merging it into the full model (with the vision and audio
encoders) and converting to .litertlm is export_litertlm.py.
"""

import argparse
import json
import random


def load_rows(paths, seed, val_frac):
    rows = []
    for p in paths.split(','):
        rows += [json.loads(l) for l in open(p, encoding='utf-8') if l.strip()]
    random.Random(seed).shuffle(rows)
    n_val = max(1, int(len(rows) * val_frac))
    return rows[n_val:], rows[:n_val]


def to_chat(r):
    return {
        'prompt': [{'role': 'system', 'content': r['system']}, {'role': 'user', 'content': r['prompt']}],
        'completion': [{'role': 'assistant', 'content': r['target']}],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', required=True, help='comma list of jsonl files')
    ap.add_argument('--out', required=True)
    ap.add_argument('--base', default='google/gemma-4-E2B-it')
    ap.add_argument('--epochs', type=float, default=2)
    ap.add_argument('--lr', type=float, default=2e-4)
    ap.add_argument('--rank', type=int, default=16)
    ap.add_argument('--batch', type=int, default=8)
    ap.add_argument('--accum', type=int, default=2)
    ap.add_argument('--max-len', type=int, default=1024)
    ap.add_argument('--val-frac', type=float, default=0.03)
    ap.add_argument('--fp16', action='store_true', help='T4/P100: no bf16')
    ap.add_argument('--qlora', action='store_true', help='4-bit base (bitsandbytes), for 16 GB cards')
    ap.add_argument('--seed', type=int, default=7)
    o = ap.parse_args()

    import torch  # pylint: disable=import-outside-toplevel
    from datasets import Dataset  # pylint: disable=import-outside-toplevel
    from peft import LoraConfig  # pylint: disable=import-outside-toplevel
    from transformers import AutoModelForCausalLM, AutoTokenizer  # pylint: disable=import-outside-toplevel
    from trl import SFTConfig, SFTTrainer  # pylint: disable=import-outside-toplevel

    train, val = load_rows(o.data, o.seed, o.val_frac)
    print(f'{len(train)} train rows, {len(val)} validation rows')
    dtype = torch.float16 if o.fp16 else torch.bfloat16
    kw = {'torch_dtype': dtype, 'device_map': 'auto'}
    if o.qlora:
        from transformers import BitsAndBytesConfig  # pylint: disable=import-outside-toplevel
        kw['quantization_config'] = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type='nf4',
                                                       bnb_4bit_compute_dtype=dtype)
    tok = AutoTokenizer.from_pretrained(o.base)
    model = AutoModelForCausalLM.from_pretrained(o.base, **kw)
    lora = LoraConfig(
        r=o.rank, lora_alpha=2 * o.rank, lora_dropout=0.05, task_type='CAUSAL_LM',
        # The text decoder only: not the vision or audio towers.
        target_modules=r'.*language_model.*\.(q_proj|k_proj|v_proj|o_proj|gate_proj|up_proj|down_proj)',
    )
    cfg = SFTConfig(
        output_dir=o.out, num_train_epochs=o.epochs, learning_rate=o.lr, lr_scheduler_type='cosine',
        warmup_ratio=0.03, per_device_train_batch_size=o.batch, gradient_accumulation_steps=o.accum,
        max_length=o.max_len, bf16=not o.fp16, fp16=o.fp16, logging_steps=20, eval_strategy='steps',
        eval_steps=200, save_steps=200, save_total_limit=2, report_to=[], seed=o.seed,
        gradient_checkpointing=True, completion_only_loss=True,
    )
    trainer = SFTTrainer(model=model, args=cfg, peft_config=lora, processing_class=tok,
                         train_dataset=Dataset.from_list([to_chat(r) for r in train]),
                         eval_dataset=Dataset.from_list([to_chat(r) for r in val]))
    trainer.train()
    trainer.save_model(o.out)
    print(f'adapter in {o.out}; next: export_litertlm.py')


if __name__ == '__main__':
    main()
