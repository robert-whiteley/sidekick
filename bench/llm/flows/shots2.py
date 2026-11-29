import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from flowlib import parse
from shots import EXAMPLES as BASE
# (b) more examples: talk about a tool, a message to me myself, a reply to a statement.
EXAMPLES = BASE + [
    ('Email me a list of fun facts', 'answer'),
    ('My timer went off late yesterday', 'answer'),
    ('What does the word reminder mean?', 'answer'),
    ('In ten minutes tell me a joke', 'routine'),
    ('Who wrote Hamlet?', 'answer'),
]


def system(d):
    ex = '\n'.join(f'Request: {q}\n{a}' for q, a in EXAMPLES)
    return d['system'] + '\nExamples:\n' + ex


SYSTEMS = {'main': system}
def route(ask, it, d): return parse(ask('main', it['prompt']), set(d['tools']))
