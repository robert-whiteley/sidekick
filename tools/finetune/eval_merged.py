"""Scores the one-pass format (render.ts merged.jsonl) on the benches' own cases.

A model tuned on the app's existing prompts (app-sorter / app-fill) needs nothing new: convert it
and run the usual benches on the file, e.g. `bash bench/llm/run.sh decide tuned.litertlm OUT`
and `... fill ...`, and compare with the same benches on today's file. This script is for the
one-pass format, which the app does not ask yet: it asks each case of eval.json (export.ts)
with the merged system prompt and checks the reply line.

    python3 eval_merged.py EVAL.json SYSTEM.txt --litertlm model.litertlm [--held-out] [--out res.json]
    python3 eval_merged.py EVAL.json SYSTEM.txt --hf google/gemma-4-E2B-it [--adapter adapter/]

SYSTEM.txt: the merged system prompt (the "system" of any merged.jsonl row). Scored:
  route   the reply's first word is one of the case's wanted labels (do:<tool> -> <tool>);
  args    for cases with expected arguments (bench/answers cases.ts), each expected value is in
          the reply's JSON (case-insensitive text match, as the fill bench's plain values);
  parse   the reply is a word, or a tool name followed by JSON that parses.
Reports all cases and the held-out split (the benches' heldOut) apart, and seconds per case.
"""

import argparse
import json
import re
import time


def parse(reply):
    reply = reply.strip().splitlines()[0] if reply.strip() else ''
    m = re.match(r'^\W*([a-z_]+)\s*(\{.*\})?\s*$', reply, re.S)
    if not m:
        return None, None, False
    args = None
    if m.group(2):
        try:
            args = json.loads(m.group(2))
        except json.JSONDecodeError:
            return m.group(1), None, False
    return m.group(1), args, True


def asker_litertlm(path, system):
    import litert_lm  # pylint: disable=import-outside-toplevel
    eng = litert_lm.Engine(path, backend=litert_lm.interfaces.CPU(), max_num_tokens=4096)

    def ask(q):
        c = eng.create_conversation(system_message=system, max_output_tokens=120)
        try:
            return c.send_message(q)['content'][0]['text']
        finally:
            c.close()
    return ask


def asker_hf(base, adapter, system):
    import torch  # pylint: disable=import-outside-toplevel
    from transformers import AutoModelForCausalLM, AutoTokenizer  # pylint: disable=import-outside-toplevel
    tok = AutoTokenizer.from_pretrained(base)
    model = AutoModelForCausalLM.from_pretrained(base, torch_dtype=torch.bfloat16, device_map='auto')
    if adapter:
        from peft import PeftModel  # pylint: disable=import-outside-toplevel
        model = PeftModel.from_pretrained(model, adapter)

    def ask(q):
        text = tok.apply_chat_template([{'role': 'system', 'content': system}, {'role': 'user', 'content': q}],
                                       tokenize=False, add_generation_prompt=True)
        enc = tok(text, return_tensors='pt').to(model.device)
        with torch.no_grad():
            out = model.generate(**enc, max_new_tokens=120, do_sample=False)
        return tok.decode(out[0][enc['input_ids'].shape[1]:], skip_special_tokens=True)
    return ask


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('eval')
    ap.add_argument('system')
    ap.add_argument('--litertlm')
    ap.add_argument('--hf')
    ap.add_argument('--adapter')
    ap.add_argument('--held-out', action='store_true', help='only the held-out split')
    ap.add_argument('--out')
    o = ap.parse_args()
    system = open(o.system, encoding='utf-8').read()
    ask = asker_litertlm(o.litertlm, system) if o.litertlm else asker_hf(o.hf, o.adapter, system)
    cases = [c for c in json.load(open(o.eval)) if not c.get('photo') and not c.get('file') and not c.get('prev')]
    if o.held_out:
        cases = [c for c in cases if c['heldOut']]
    res = []
    for c in cases:
        t0 = time.time()
        reply = ask(c['q'])
        secs = time.time() - t0
        word, args, ok = parse(reply)
        want = [w.replace('do:', '') for w in c['want']]
        route = word in want
        arg_ok = None
        if c.get('args') and route:
            blob = json.dumps(args or {}).lower()
            arg_ok = all(str(v).lower() in blob for v in c['args'].values())
        res.append({'id': c['id'], 'heldOut': c['heldOut'], 'reply': reply[:200], 'route': route,
                    'args': arg_ok, 'parse': ok, 'secs': round(secs, 2)})

    def line(rs, name):
        a = [r for r in rs if r['args'] is not None]
        return (f"{name}: route {sum(r['route'] for r in rs)}/{len(rs)}, args {sum(bool(r['args']) for r in a)}/{len(a)}, "
                f"parse {sum(r['parse'] for r in rs)}/{len(rs)}, median {sorted(r['secs'] for r in rs)[len(rs) // 2]} s")
    print(line(res, 'all'))
    print(line([r for r in res if r['heldOut']], 'held out'))
    if o.out:
        json.dump(res, open(o.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
