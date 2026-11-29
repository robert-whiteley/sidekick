import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from flowlib import parse
SYSTEMS = {'main': lambda d: d['system']}
def route(ask, it, d): return parse(ask('main', it['prompt']), set(d['tools']))
