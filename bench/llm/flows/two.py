import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from flowlib import parse, word
# (a) two steps: a group first, then the tool within that group (with a way back to answer).
ONLINE = ['research', 'weather']
MINE = ['recap', 'location', 'play_recording', 'find_on_phone']

GROUPS = (
    'You sort requests to a phone assistant. Reply with one word only.\n'
    'answer: a question, a chat, advice, or a request to write, explain or plan something, also '
    'about what a phone feature is or how it works, or about a photo or file sent with the request.\n'
    'memory: about my own life: what I saw, heard, said, did, have, planned or noted, people I '
    'know, my own things and papers, where I left or parked something, and recaps.\n'
    'online: needs current public facts from the internet: prices, scores, recent events, news, '
    'the weather, or research on a topic.\n'
    'phone: I want the phone to do something now: message, call, set, start, stop, switch, open, '
    'play, show, read out or check something on the phone or in Sidekick.\n'
    'Asking you to text, call or email me myself is answer (you reply here).'
)


def tool_system(d, names, intro, extra):
    lines = '\n'.join(f'{n}: {d["descs"][n]}' for n in names)
    return (
        'You pick the tool for a request to a phone assistant. Reply with one word only.\n'
        + intro + '\n' + extra + '\n' + lines
    )


def phone_names(d):
    return [n for n in d['tools'] if n not in ONLINE]


SYSTEMS = {
    'groups': GROUPS,
    'phone': lambda d: tool_system(
        d, phone_names(d), 'The phone tool that does what I ask:',
        'answer: none of these; talking about a tool, or a question it does not do.'),
    'online': (
        'You pick how to find current facts for a request. Reply with one word only.\n'
        'lookup: a web search for a fact (prices, scores, opening times, recent events).\n'
        'news: the latest news or headlines, in general or on a topic.\n'
        'weather: the weather forecast here or somewhere on Earth.\n'
        'research: only when I ask you to research a topic: several searches and a short report.\n'
        'answer: needs no internet: general knowledge that does not change.'
    ),
    'mine': lambda d: tool_system(
        d, MINE, 'Where the answer about my own life comes from:',
        'memory: my saved memories answer it (what I saw, heard, said, did or noted).'),
}


def route(ask, it, d):
    tools = set(d['tools'])
    g = word(ask('groups', it['prompt']))
    if g == 'phone':
        return parse(ask('phone', it['prompt']), tools)
    if g == 'online':
        return parse(ask('online', it['prompt']), tools)
    if g == 'memory':
        return parse(ask('mine', it['prompt']), tools)
    return parse(g, tools) if g in tools else 'answer'
