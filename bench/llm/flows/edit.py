"""A sorter variant: main's prompt (dump-69) with some tool lines changed and examples added.
Set VARIANT_LINES (json {tool: new desc}) and VARIANT_EXAMPLES (json [[q, a], ...]) in env."""
import sys, os, json; sys.path.insert(0, os.path.dirname(__file__)); from flowlib import parse
LINES = json.loads(os.environ.get('VARIANT_LINES', '{}'))
EXAMPLES = json.loads(os.environ.get('VARIANT_EXAMPLES', '[]'))


def system(d):
    s = d['system']
    for t, desc in LINES.items():
        old = f"\n{t}: {d['descs'][t]}\n"
        assert old in s, t
        s = s.replace(old, f"\n{t}: {desc}\n")
    for q, a in EXAMPLES:
        s += f'\nRequest: {q}\n{a}'
    return s


SYSTEMS = {'main': system}
def route(ask, it, d): return parse(ask('main', it['prompt']), set(d['tools']))
