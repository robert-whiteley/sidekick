"""The app's two passes: each request sorted alone; on follow_up, again after an earlier exchange
(PREV_Q / PREV_A, unrelated by default). Counts second passes in FU_COUNT (a file)."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from flowlib import parse, word
Q = os.environ.get('PREV_Q', 'Turn on online lookup')
A = os.environ.get('PREV_A', 'Done: turn on online lookup.')
import json
EXAMPLES = json.loads(os.environ.get('VARIANT_EXAMPLES', '[]'))
LINE = os.environ.get('VARIANT_FU_LINE')


def system(d):
    s = d['system']
    if LINE:
        i = s.index('\nfollow_up: ')
        j = s.index('\n', i + 1)
        s = s[:i] + '\nfollow_up: ' + LINE + s[j:]
    for q, a in EXAMPLES:
        s += f'\nRequest: {q}\n{a}'
    return s


SYSTEMS = {'main': system}
SECOND = []


def route(ask, it, d):
    q, a = it.get('prev', (Q, A))
    first = ask('main', it['prompt'])
    w = word(first)
    named = parse(first, set(d['tools'])) != 'answer' or w in ('answer', 'memory', 'memory_search')
    if os.environ.get('FU_MODE') == 'unnamed':
        if named and w not in ('follow_up', 'followup'):
            return parse(first, set(d['tools']))
    elif w not in ('follow_up', 'followup'):
        return parse(first, set(d['tools']))
    SECOND.append(it['id'])
    out = os.environ.get('FU_COUNT')
    if out:
        open(out, 'a').write(it['id'] + '\n')
    again = ask('main', f'Earlier, for context only: I asked "{q}" and you replied "{a}"\n{it["prompt"]}')
    if word(again) in ('follow_up', 'followup'):
        return 'answer'
    return parse(again, set(d['tools']))
