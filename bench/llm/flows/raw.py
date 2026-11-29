import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import edit
SYSTEMS = edit.SYSTEMS


def route(ask, it, d):
    r = ask('main', it['prompt'])
    if it.get('extra'): print('RAW', it['id'], repr(r), flush=True)
    return edit.parse(r, set(d['tools']))
