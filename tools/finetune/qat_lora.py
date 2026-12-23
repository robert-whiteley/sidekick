"""LoRA on Google's QAT mobile weights, trained through the same rounding the phone's file uses.

    python3 qat_lora.py --data app-sorter.jsonl,app-fill.jsonl --out adapter/ [--steps N]
    torchrun --nproc_per_node 2 qat_lora.py ...        # Kaggle 2x T4

Why this and not train.py: the app's `.litertlm` keeps Google's mixed 2/4/8-bit weights, and its
decoder weights are bit for bit the packed integers of `google/gemma-4-E2B-it-qat-mobile-transformers`
(checked: same bytes, same per-channel scales; patch_litertlm.py checks it again for every
tensor). So a tune that keeps those scales can be written straight back into the app's file:
same size, same speed, same graph, only some integers changed. To make the adapter's effect
survive that, every adapted layer computes its weight as

    W = scale * clamp(round((codes * scale + s * B @ A) / scale), lo, hi)

in the forward pass (gradients pass the rounding straight through), which is exactly the
integer patch_litertlm.py writes. The 2-bit MLP layers (15-34) only change where the adapter
moves a weight across a rounding step, and the loss sees that.

The activation rounding the checkpoint carries (input and output scales, int8) is kept in the
forward pass as the QAT model has it, with a straight-through gradient (transformers' version
rounds with no gradient, which would stop training at the first layer).

Rows are {system, prompt, target[, history]} (render.ts, open_data.py). The text is the chat
template's own rendering, as LiteRT-LM writes it (bench/llm/ask.py prints the same):
<bos><|turn>system\\n{system}<turn|>\\n<|turn>user\\n{prompt}<turn|>\\n<|turn>model\\n{target}<turn|>
Only the reply and its end token are trained.

Writes adapter.safetensors ({module}.lora_A, .lora_B, .scaling) and train-log.json to --out.
"""

import argparse
import json
import math
import os
import random
import re
import time

TARGETS = r'model\.language_model\.layers\.\d+\.(self_attn\.(q|k|v|o)_proj|mlp\.(gate|up|down)_proj)$'


def render(r):
    """The chat template as LiteRT-LM renders it (Gemma 4)."""
    s = '<bos>'
    if r.get('system'):
        s += f"<|turn>system\n{r['system']}<turn|>\n"
    for user, said in r.get('history') or []:
        s += f'<|turn>user\n{user}<turn|>\n<|turn>model\n{said}<turn|>\n'
    return s + f"<|turn>user\n{r['prompt']}<turn|>\n<|turn>model\n", f"{r['target']}<turn|>"


def load_rows(paths):
    rows = []
    for p in paths.split(','):
        weight = 1.0
        if ':' in p and not os.path.exists(p):
            p, w = p.rsplit(':', 1)
            weight = float(w)
        xs = [json.loads(l) for l in open(p, encoding='utf-8') if l.strip()]
        # file:0.5 keeps half the rows, file:2 repeats them twice (rounded).
        whole, frac = int(weight), weight - int(weight)
        rows += xs * whole + random.Random(len(xs)).sample(xs, int(len(xs) * frac))
    return rows


START = time.time()  # the time budget counts model load and the first validation too


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', required=True, help='comma list of jsonl files, each optionally file:weight')
    ap.add_argument('--out', required=True)
    ap.add_argument('--base', default='google/gemma-4-E2B-it-qat-mobile-transformers')
    ap.add_argument('--rank', type=int, default=16)
    ap.add_argument('--alpha', type=float, default=32)
    ap.add_argument('--lr', type=float, default=2e-4)
    ap.add_argument('--epochs', type=float, default=1)
    ap.add_argument('--steps', type=int, default=0, help='stop after this many optimizer steps (0: epochs)')
    ap.add_argument('--batch-tokens', type=int, default=8192, help='tokens per GPU per micro-batch')
    ap.add_argument('--accum', type=int, default=2)
    ap.add_argument('--max-len', type=int, default=4096)
    ap.add_argument('--val', type=int, default=64, help='rows held back for the validation loss')
    ap.add_argument('--dtype', default='fp16', choices=['fp16', 'bf16', 'fp32'])
    ap.add_argument('--no-srq', action='store_true', help='drop the activation rounding')
    ap.add_argument('--max-hours', type=float, default=10.5)
    ap.add_argument('--seed', type=int, default=7)
    o = ap.parse_args()

    import torch  # pylint: disable=import-outside-toplevel
    import torch.nn.functional as F  # pylint: disable=import-outside-toplevel
    from safetensors.torch import save_file  # pylint: disable=import-outside-toplevel
    from transformers import AutoModelForImageTextToText, AutoTokenizer  # pylint: disable=import-outside-toplevel
    from transformers.integrations import gemma_quant as gq  # pylint: disable=import-outside-toplevel

    world = int(os.environ.get('WORLD_SIZE', '1'))
    rank_id = int(os.environ.get('RANK', '0'))
    local = int(os.environ.get('LOCAL_RANK', '0'))
    if world > 1:
        torch.distributed.init_process_group('nccl')
    dev = torch.device('cuda', local) if torch.cuda.is_available() else torch.device('cpu')
    if dev.type == 'cuda':
        torch.cuda.set_device(dev)
    main_proc = rank_id == 0
    dtype = {'fp16': torch.float16, 'bf16': torch.bfloat16, 'fp32': torch.float32}[o.dtype]
    if dev.type == 'cpu':
        dtype = torch.float32

    class RoundSTE(torch.autograd.Function):
        @staticmethod
        def forward(ctx, x):  # pylint: disable=arguments-differ
            return torch.round(x)

        @staticmethod
        def backward(ctx, g):  # pylint: disable=arguments-differ
            return g

    def srq_ste(x, scale, bits=8):
        if o.no_srq:
            return x
        scale = scale.to(x.dtype)
        hi = 2 ** (bits - 1) - 1
        calibrated = scale != 0
        safe = torch.where(calibrated, scale, torch.ones_like(scale))
        xq = torch.clamp(RoundSTE.apply(x / safe), -hi - 1, hi) * safe
        return torch.where(calibrated, xq, x)

    gq.apply_srq = srq_ste  # QuantizedLinear.forward looks it up here

    class QatLora(torch.nn.Module):
        """A gemma_quant QuantizedLinear plus a LoRA that is rounded with the layer's own scales."""

        def __init__(self, q, r, alpha):
            super().__init__()
            self.q = q
            self.bits = int(q.num_bits)
            self.scaling = alpha / r
            self.lora_A = torch.nn.Parameter(torch.empty(r, q.in_features, device=q.weight.device))
            self.lora_B = torch.nn.Parameter(torch.zeros(q.out_features, r, device=q.weight.device))
            torch.nn.init.kaiming_uniform_(self.lora_A, a=math.sqrt(5))

        def weight_q(self):
            q = self.q
            unpack = {2: gq._unpack_int2, 4: gq._unpack_int4}.get(self.bits)  # pylint: disable=protected-access
            codes = (unpack(q.weight, q.in_features) if unpack else q.weight).float()
            s = q.weight_scale.float()
            w = codes + (self.scaling * (self.lora_B @ self.lora_A)) / s
            lo, hi = -(2 ** (self.bits - 1)), 2 ** (self.bits - 1) - 1
            return torch.clamp(RoundSTE.apply(w), lo, hi) * s

        def forward(self, x):
            x = srq_ste(x, self.q.input_activation_scale)
            out = F.linear(x, self.weight_q().to(x.dtype), self.q.bias)
            return srq_ste(out, self.q.output_activation_scale)

    tok = AutoTokenizer.from_pretrained(o.base)
    rows = load_rows(o.data)
    random.Random(o.seed).shuffle(rows)
    examples = []
    for r in rows:
        p, t = render(r)
        pi = tok(p, add_special_tokens=False)['input_ids']
        ti = tok(t, add_special_tokens=False)['input_ids']
        if len(pi) + len(ti) > o.max_len:
            continue
        examples.append((pi, ti))
    assert examples, 'no rows fit --max-len'
    if main_proc:
        print(f'{len(examples)} rows of {len(rows)} fit; bos id {examples[0][0][0]}; '
              f'median length {sorted(len(a)+len(b) for a, b in examples)[len(examples)//2]}', flush=True)
    val, train = examples[:o.val], examples[o.val:]

    model = AutoModelForImageTextToText.from_pretrained(o.base, dtype=dtype, device_map={'': dev})
    model.config.use_cache = False
    for p in model.parameters():
        p.requires_grad_(False)
    adapted = {}
    for name, mod in list(model.named_modules()):
        if re.search(TARGETS, name) and isinstance(mod, gq.QuantizedLinear):
            new = QatLora(mod, o.rank, o.alpha)
            model.set_submodule(name, new)
            adapted[name] = new
    assert adapted, 'no layer matched'
    model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={'use_reentrant': False})
    model.enable_input_require_grads()
    params = [p for m in adapted.values() for p in (m.lora_A, m.lora_B)]
    if main_proc:
        bits = {}
        for m in adapted.values():
            bits[m.bits] = bits.get(m.bits, 0) + 1
        print(f'{len(adapted)} layers adapted {bits}; {sum(p.numel() for p in params)/1e6:.1f} M parameters', flush=True)
    if world > 1:
        for p in params:
            torch.distributed.broadcast(p.data, 0)

    def batches(xs, seed):
        """Rows of similar length together, about batch-tokens padded tokens per micro-batch."""
        idx = sorted(range(len(xs)), key=lambda i: len(xs[i][0]) + len(xs[i][1]))
        out, cur, longest = [], [], 0
        for i in idx:
            n = len(xs[i][0]) + len(xs[i][1])
            if cur and max(longest, n) * (len(cur) + 1) > o.batch_tokens:
                out.append(cur)
                cur, longest = [], 0
            cur.append(i)
            longest = max(longest, n)
        if cur:
            out.append(cur)
        random.Random(seed).shuffle(out)
        return out

    def collate(xs, ids):
        n = max(len(xs[i][0]) + len(xs[i][1]) for i in ids)
        inp = torch.zeros(len(ids), n, dtype=torch.long)
        lab = torch.full((len(ids), n), -100, dtype=torch.long)
        att = torch.zeros(len(ids), n, dtype=torch.long)
        for j, i in enumerate(ids):
            a, b = xs[i]
            seq = a + b
            inp[j, :len(seq)] = torch.tensor(seq)
            lab[j, len(a):len(seq)] = torch.tensor(b)
            att[j, :len(seq)] = 1
        return inp.to(dev), lab.to(dev), att.to(dev)

    def reply_logits(inp, lab, att):
        """Logits only where a reply token is predicted: the head over every position of a long
        prompt is 262,144 wide and does not fit a T4."""
        with torch.autocast(dev.type, dtype=dtype, enabled=dtype != torch.float32):
            h = model.model(input_ids=inp, attention_mask=att).last_hidden_state
            sel = lab[:, 1:] != -100
            lg = model.lm_head(h[:, :-1][sel])
            cap = getattr(model.config.get_text_config(), 'final_logit_softcapping', None)
            if cap is not None:
                lg = torch.tanh(lg / cap) * cap
        return lg.float(), sel

    def loss_of(ids_xs, ids):
        inp, lab, att = collate(ids_xs, ids)
        lg, sel = reply_logits(inp, lab, att)
        return F.cross_entropy(lg, lab[:, 1:][sel], reduction='sum'), int(sel.sum())

    def evaluate():
        model.eval()
        tot, n, right = 0.0, 0, 0
        with torch.no_grad():
            for ids in batches(val, 0):
                inp, lab, att = collate(val, ids)
                lg, sel = reply_logits(inp, lab, att)
                want = lab[:, 1:][sel]
                tot += float(F.cross_entropy(lg, want, reduction='sum'))
                n += int(sel.sum())
                # Whole reply right under greedy reading, token by token (teacher forced).
                wrong = torch.zeros(sel.shape, dtype=torch.bool, device=sel.device)
                wrong[sel] = lg.argmax(-1) != want
                right += int((~wrong.any(-1)).sum())
        model.train()
        return tot / max(n, 1), right / max(len(val), 1)

    my = lambda bs: bs[rank_id::world]  # noqa: E731
    per_epoch = len(my(batches(train, 0))) // o.accum
    total = o.steps or max(1, int(per_epoch * o.epochs))
    opt = torch.optim.AdamW(params, lr=o.lr, weight_decay=0.0)
    sched = torch.optim.lr_scheduler.LambdaLR(
        opt, lambda s: min(1.0, (s + 1) / max(1, total // 30)) * 0.5 * (1 + math.cos(math.pi * min(s, total) / total)))
    scaler = torch.amp.GradScaler(enabled=dtype == torch.float16)
    log = {'args': vars(o), 'rows': len(examples), 'steps': total, 'train': [], 'val': []}
    if main_proc:
        v = evaluate()
        log['val'].append({'step': 0, 'loss': v[0], 'exact': v[1]})
        print(f'step 0 val loss {v[0]:.4f} exact {v[1]:.3f}; {total} steps', flush=True)

    def save():
        os.makedirs(o.out, exist_ok=True)
        tensors = {}
        for name, m in adapted.items():
            tensors[f'{name}.lora_A'] = m.lora_A.detach().float().cpu().contiguous()
            tensors[f'{name}.lora_B'] = m.lora_B.detach().float().cpu().contiguous()
            tensors[f'{name}.scaling'] = torch.tensor([m.scaling])
        tmp = os.path.join(o.out, 'adapter.tmp')
        save_file(tensors, tmp, metadata={'base': o.base, 'rank': str(o.rank)})
        os.replace(tmp, os.path.join(o.out, 'adapter.safetensors'))
        json.dump(log, open(os.path.join(o.out, 'train-log.json'), 'w'), indent=1)

    t0, step, epoch = time.time(), 0, 0
    model.train()
    done = False
    while not done:
        bs = my(batches(train, o.seed + epoch))
        for k in range(0, len(bs) - o.accum + 1, o.accum):
            tot_loss, tot_n = 0.0, 0
            for ids in bs[k:k + o.accum]:
                loss, n = loss_of(train, ids)
                scaler.scale(loss / 1000.0).backward()  # sum over tokens; normalised below
                tot_loss += float(loss)
                tot_n += n
            nt = torch.tensor([tot_n], device=dev, dtype=torch.float32)
            if world > 1:
                for p in params:
                    if p.grad is not None:
                        torch.distributed.all_reduce(p.grad)
                torch.distributed.all_reduce(nt)
            for p in params:
                if p.grad is not None:
                    p.grad.mul_(1000.0 / float(nt))
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(params, 1.0)
            scaler.step(opt)
            scaler.update()
            opt.zero_grad(set_to_none=True)
            sched.step()
            step += 1
            if main_proc and (step % 10 == 0 or step == 1):
                el = time.time() - t0
                print(f'step {step}/{total} loss {tot_loss / max(tot_n, 1):.4f} lr {sched.get_last_lr()[0]:.2e} '
                      f'{el / step:.1f} s/step, scale {scaler.get_scale():.0f}', flush=True)
                log['train'].append({'step': step, 'loss': tot_loss / max(tot_n, 1), 'sec': el})
            if main_proc and step % 200 == 0:
                v = evaluate()
                log['val'].append({'step': step, 'loss': v[0], 'exact': v[1]})
                print(f'step {step} val loss {v[0]:.4f} exact {v[1]:.3f}', flush=True)
                save()  # a killed session still leaves the latest adapter
            # Every rank must agree on stopping, or one leaves and the rest hang in all_reduce.
            stop = torch.tensor([float(step >= total or time.time() - START > o.max_hours * 3600)], device=dev)
            if world > 1:
                torch.distributed.all_reduce(stop, op=torch.distributed.ReduceOp.MAX)
            if float(stop) > 0:
                done = True
                break
        epoch += 1
    if main_proc:
        v = evaluate()
        log['val'].append({'step': step, 'loss': v[0], 'exact': v[1]})
        print(f'final val loss {v[0]:.4f} exact {v[1]:.3f}; {(time.time()-t0)/3600:.2f} h', flush=True)
        save()
        print(f'adapter in {o.out}; next: patch_litertlm.py', flush=True)
    if world > 1:
        torch.distributed.destroy_process_group()


if __name__ == '__main__':
    main()
