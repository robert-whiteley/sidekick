import re


def word(text):
    m = re.search(r'[a-z_]+', text.strip(), re.I)
    return m.group(0).lower() if m else ''


def parse(text, tools):
    w = word(text)
    if w in ('lookup', 'news'): return 'lookup'
    if w in ('memory', 'memory_search'): return 'answer'
    if w in tools: return 'do:' + w
    inside = sorted([t for t in tools if len(w.split('_')) > 1 and t in w], key=len, reverse=True)
    if inside: return 'do:' + inside[0]
    return 'answer'
