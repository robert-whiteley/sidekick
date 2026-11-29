import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from flowlib import parse, word
import two
from shots2 import EXAMPLES
# (a) with (b): two steps, each with worked examples (the group step echoed the request's verb).


def group_of(a):
    if a == 'answer': return 'answer'
    if a == 'memory' or a in two.MINE: return 'memory'
    if a in ('lookup', 'news') or a in two.ONLINE: return 'online'
    return 'phone'


def ex(pairs):
    return '\nExamples:\n' + '\n'.join(f'Request: {q}\n{a}' for q, a in pairs)


SYSTEMS = {
    'groups': two.GROUPS + ex([(q, group_of(a)) for q, a in EXAMPLES]),
    'phone': lambda d: two.SYSTEMS['phone'](d) + ex([(q, a) for q, a in EXAMPLES if group_of(a) in ('phone', 'answer')]),
    'online': two.SYSTEMS['online'],
    'mine': two.SYSTEMS['mine'],
}


def route(ask, it, d):
    tools = set(d['tools'])
    g = word(ask('groups', it['prompt']))
    if g == 'online':
        return parse(ask('online', it['prompt']), tools)
    if g == 'memory':
        return parse(ask('mine', it['prompt']), tools)
    if g == 'answer':
        return 'answer'
    return parse(ask('phone', it['prompt']), tools)  # phone, or a verb echoed
