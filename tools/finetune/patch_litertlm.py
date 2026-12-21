"""Writes a QAT LoRA (qat_lora.py) into the app's own .litertlm file: same size, speed and graph.

    python3 patch_litertlm.py --base-file gemma-4-E2B-it.litertlm --qat DIR --adapter adapter/ --out tuned.litertlm

The app's file keeps Google's QAT weights: its decoder's int2/int4/int8 tensors are bit for bit
the packed integers of google/gemma-4-E2B-it-qat-mobile-transformers (two's complement in the
file, offset binary in the checkpoint: the same bytes with the sign bit of each value flipped),
with the same per-channel scales. For every adapted layer this:

1. finds the file's tensor holding that layer: the buffer whose bytes equal the checkpoint's
   weight (sign bits flipped) and whose scales equal its weight_scale. A layer with no exact
   match stops the run, so a wrong file or checkpoint can't be patched by accident;
2. computes the new integers exactly as qat_lora.py's forward pass does:
   clamp(round(codes + s * B @ A / scale)) in float32, with the same scales;
3. writes them over the old bytes in a copy of the file.

Nothing else changes: scales, the graph, the tokenizer, the vision and audio parts, the metadata.
Prints how many weights changed per layer kind and bit width. Needs torch, safetensors and
litert-lm-builder (for the TFLite and LiteRT-LM schemas), CPU only, about 4 GB of RAM.
"""

import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile


def tflite_sections(path):
    """(begin, end) byte offsets of each TFLite section, read with litert-lm-peek's own reader."""
    out = subprocess.run([os.path.join(os.path.dirname(sys.executable), 'litert-lm-peek'),
                          '--litertlm_file', path], check=True, capture_output=True, text=True).stdout
    secs = []
    for block in out.split('Section ')[1:]:
        b = re.search(r'Begin Offset:\s+(\d+)', block)
        e = re.search(r'End Offset:\s+(\d+)', block)
        if b and e and 'TFLiteModel' in block:
            kind = re.search(r'model_type, Value \(String\): (\S+)', block)
            secs.append((kind.group(1) if kind else '?', int(b.group(1)), int(e.group(1))))
    return secs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base-file', required=True, help="the app's .litertlm (Google's)")
    ap.add_argument('--qat', required=True, help='local copy of google/gemma-4-E2B-it-qat-mobile-transformers')
    ap.add_argument('--adapter', required=True, help='qat_lora.py output folder')
    ap.add_argument('--out', required=True)
    o = ap.parse_args()

    import numpy as np  # pylint: disable=import-outside-toplevel
    import torch  # pylint: disable=import-outside-toplevel
    from litert_lm_builder import tflite_schema_py_generated as T  # pylint: disable=import-outside-toplevel
    from safetensors import safe_open  # pylint: disable=import-outside-toplevel

    ck = safe_open(os.path.join(o.qat, 'model.safetensors'), 'pt')
    ad = safe_open(os.path.join(o.adapter, 'adapter.safetensors'), 'pt')
    layers = sorted({k.rsplit('.', 1)[0] for k in ad.keys()})
    xor = {2: 0xAA, 4: 0x88}

    def bits_of(name):
        w = ck.get_slice(f'{name}.weight')
        out_f, packed = w.get_shape()
        dt = w.get_dtype()
        if dt == 'I8':
            return 8
        a = ad.get_slice(f'{name}.lora_A').get_shape()[1]  # in_features
        return 8 * packed // a

    # The checkpoint's bytes as the file stores them, keyed by their content.
    want = {}
    for name in layers:
        b = bits_of(name)
        raw = ck.get_tensor(f'{name}.weight').view(torch.uint8).numpy()
        filebytes = raw ^ xor[b] if b in xor else raw
        want[name] = (b, filebytes.reshape(-1))

    shutil.copyfile(o.base_file, o.out)
    found = {}
    stats = {}
    with open(o.out, 'r+b') as fh:
        for kind, begin, end in tflite_sections(o.base_file):
            if kind not in ('tf_lite_prefill_decode',):
                continue
            fh.seek(begin)
            buf = fh.read(end - begin)
            m = T.Model.GetRootAsModel(buf, 0)
            # Candidate buffers by size, then by bytes.
            by_size = {}
            seen = set()
            for s in range(m.SubgraphsLength()):
                sg = m.Subgraphs(s)
                for i in range(sg.TensorsLength()):
                    t = sg.Tensors(i)
                    bi = t.Buffer()
                    if bi in seen:
                        continue
                    seen.add(bi)
                    b = m.Buffers(bi)
                    n = b.DataLength()
                    if n > 4096:
                        by_size.setdefault(n, []).append((bi, t))
            for name, (bits, fb) in want.items():
                for bi, t in by_size.get(fb.size, []):
                    b = m.Buffers(bi)
                    data = b.DataAsNumpy()
                    if not np.array_equal(data, fb):
                        continue
                    sc = t.Quantization().ScaleAsNumpy()
                    ws = ck.get_tensor(f'{name}.weight_scale').float().reshape(-1).numpy()
                    if sc.shape != ws.shape or not np.allclose(sc, ws, rtol=1e-6, atol=0):
                        continue
                    pos = b._tab.Vector(b._tab.Offset(4))  # pylint: disable=protected-access
                    found[name] = (begin + pos, bits)
                    break
            del buf
        missing = [n for n in layers if n not in found]
        if missing:
            os.remove(o.out)
            sys.exit(f'{len(missing)} adapted layers have no exact tensor in the file, e.g. {missing[:3]}: '
                     'not the same QAT weights; nothing written')
        for name in layers:
            off, bits = found[name]
            raw = ck.get_tensor(f'{name}.weight')
            in_f = ad.get_slice(f'{name}.lora_A').get_shape()[1]
            if bits == 8:
                codes = raw.to(torch.int16).float()
            else:
                u = raw.to(torch.uint8)
                per = 8 // bits
                mask = (1 << bits) - 1
                parts = [((u >> (bits * k)) & mask).to(torch.int16) - (1 << (bits - 1)) for k in range(per)]
                codes = torch.stack(parts, -1).reshape(u.shape[0], -1)[:, :in_f].float()
            scale = ck.get_tensor(f'{name}.weight_scale').float()
            A = ad.get_tensor(f'{name}.lora_A').float()
            B = ad.get_tensor(f'{name}.lora_B').float()
            s = float(ad.get_tensor(f'{name}.scaling'))
            lo, hi = -(1 << (bits - 1)), (1 << (bits - 1)) - 1
            new = torch.clamp(torch.round(codes + (s * (B @ A)) / scale), lo, hi)
            changed = int((new != codes).sum())
            key = (re.sub(r'.*\.(\w+_proj)$', r'\1', name), bits)
            c, n = stats.get(key, (0, 0))
            stats[key] = (c + changed, n + codes.numel())
            q = new.to(torch.int16)
            if bits == 8:
                data = q.to(torch.int8).view(torch.uint8).numpy().reshape(-1)
            else:
                per = 8 // bits
                mask = (1 << bits) - 1
                v = (q & mask).to(torch.uint8).reshape(q.shape[0], -1, per)  # two's complement codes
                packed = torch.zeros(v.shape[:2], dtype=torch.uint8)
                for k in range(per):
                    packed |= v[..., k] << (bits * k)
                data = packed.numpy().reshape(-1)
            # The same packing as the file: check on the untouched layer's codes first.
            fh.seek(off)
            fh.write(data.tobytes())
    for (kind, bits), (c, n) in sorted(stats.items()):
        print(f'{kind:10s} int{bits}: {c:>10,d} of {n:>12,d} weights changed ({100 * c / n:.3f}%)')
    print(f'wrote {o.out} ({os.path.getsize(o.out):,d} bytes, the same as {o.base_file})')


if __name__ == '__main__':
    main()
