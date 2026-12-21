"""Schema-driven synthetic requests for Sidekick's routing and argument passes.

Every row's label is known by construction: the request is built from a template and the tool's
arguments are filled from the same slot values, so no model decides what is right. A teacher model
(teach.py) may later reword a request; its rewording is kept only when the values still appear.

    python3 -I synth.py SCHEMAS.json OUT.jsonl [--per-template N] [--seed S]

SCHEMAS.json comes from export.ts (the app's own tool list). A template whose tool or argument
is no longer in the app's list is skipped with a warning, so the data follows the app.

Each output line: {"id", "q", "label", "tool", "args", "kind"} where label is a sorter word
("answer", "memory", "lookup", "news") or "do:<tool>", args the expected argument object for a
tool ({"none": true} when the request asks something the tool cannot do, {"help": true} when
it only asks whether Sidekick can), and kind one of route, fill, none, can. none and can rows
train the argument pass only: their label is null, since which word the sorter gives them is
the app's choice (bench/llm/fill.ts scores them the same way).

Everything here is made up: names, places and phrasings. None is copied from bench/ or blind/;
leak_guard.py checks that.
"""

import argparse
import json
import random
import sys

NAMES = ['Sam', 'Priya', 'Lena', 'Tom', 'Aisha', 'Marco', 'Jo', 'Nadia', 'Ben', 'Keiko', 'Ravi',
         'Mum', 'Dad', 'Grandma', 'Oliver', 'Chloe', 'Dev', 'Hana', 'Luis', 'Freya']
TOWNS = ['Leeds', 'Porto', 'Kraków', 'Osaka', 'Lyon', 'Galway', 'Bergen', 'Seville', 'Utrecht',
         'Brighton', 'Dundee', 'Graz', 'Bologna', 'Aarhus', 'Cork', 'Toulouse']
COUNTRIES = ['Japan', 'Brazil', 'Canada', 'Kenya', 'Norway', 'Mexico', 'India', 'Chile', 'Greece']
PLACES = ['the station', 'the library', 'the nearest pharmacy', 'the leisure centre',
          'the airport', 'the hospital', 'the town hall', 'the supermarket']
SONGS = ['some jazz', 'lo-fi beats', 'my running playlist', 'the latest episode of my history podcast',
         'calm piano music', 'something by a Brazilian samba band', '80s pop']
APPS = ['Spotify', 'Maps', 'the calculator', 'Gmail', 'WhatsApp', 'the camera', 'Settings',
        'YouTube', 'Calendar', 'Notes']
THINGS = ['buy milk', 'water the plants', 'call the garage', 'take my tablets', 'pay the gas bill',
          'book a haircut', 'send the invoice', 'pick up the parcel', 'renew my passport']
TOPICS = ['the trip to Porto', 'the kitchen quote', 'my sister\'s wedding', 'the budget meeting']
MSG = ['running ten minutes late', 'can you grab bread on the way home', 'happy birthday!',
       'the meeting moved to 3', 'see you at the café at noon', 'thanks for dinner last night']
LANGS = ['Spanish', 'French', 'German', 'Japanese', 'Italian', 'Portuguese', 'Polish', 'Dutch']
UNITS = [(5, 'miles', 'km'), (200, 'grams', 'ounces'), (3, 'cups of flour', 'grams'),
         (70, 'fahrenheit', 'celsius'), (2.5, 'litres', 'pints'), (12, 'inches', 'cm'),
         (100, 'euros', 'pounds'), (6, 'feet', 'metres')]
WHEN = ['tomorrow at 9', 'on Friday at 3pm', 'tonight at 8', 'next Monday at 10am',
        'in two hours', 'on the 14th at noon', 'this evening at 6:30']
DAYS = ['today', 'tomorrow', 'on Saturday', 'this weekend', 'next Tuesday']

# Clock times as said, and as the alarm tool wants them (HH:MM, 24-hour).
CLOCK = [('7am', '07:00'), ('6:30', '06:30'), ('half past six', '06:30'), ('quarter to eight', '07:45'),
         ('5:15 in the morning', '05:15'), ('noon', '12:00'), ('9 pm', '21:00'), ('ten past seven', '07:10'),
         ('6', '06:00'), ('7:20', '07:20')]


def gen_alarm(r):
    said, hhmm = r.choice(CLOCK)
    t = r.choice(['Wake me up at {t}', 'Set an alarm for {t}', 'Alarm at {t} please',
                  'I need to be up at {t}, set an alarm', 'Can you get me up at {t} tomorrow'])
    return t.format(t=said), {'time': hhmm, 'do': 'set'}


def gen_alarm_other(r):
    return r.choice([('Turn off my alarms', {'do': 'cancel'}), ('Snooze', {'do': 'snooze'}),
                     ('When does my next alarm go off?', {'do': 'next'}),
                     ('Show me my alarms', {'do': 'show'})])


def gen_timer(r):
    n = r.choice([3, 5, 10, 12, 20, 25, 45])
    lab = r.choice(['', 'pasta', 'eggs', 'laundry', 'parking'])
    q = r.choice(['Set a {n} minute timer', 'Timer for {n} minutes', 'Count down {n} minutes',
                  'Start a {n}-minute timer for the {l}' if lab else 'Give me {n} minutes on a timer'])
    a = {'minutes': n}
    if lab and '{l}' in q:
        a['label'] = lab
    return q.format(n=n, l=lab), a


def gen_reminder(r):
    what, when = r.choice(THINGS), r.choice(WHEN)
    q = r.choice(['Remind me to {w} {t}', '{T}, remind me to {w}', 'Don\'t let me forget to {w} {t}'])
    return q.format(w=what, t=when, T=when[0].upper() + when[1:]), {'what': what, 'when': when}


def gen_message(r):
    to, text = r.choice(NAMES), r.choice(MSG)
    q = r.choice(['Text {n} {m}', 'Send {n} a message saying {m}', 'Tell {n} on WhatsApp {m}',
                  'Message {n}: {m}'])
    a = {'to': to, 'text': text}
    if 'WhatsApp' in q:
        a['app'] = 'whatsapp'
    return q.format(n=to, m=text), a


def gen_email(r):
    to = r.choice(NAMES)
    subj, body = r.choice([('the report', 'the report is attached and ready for review'),
                           ('Friday', 'I can\'t make Friday, can we move it to Monday'),
                           ('the invoice', 'please send the invoice for October')])
    q = r.choice(['Email {n} that {b}', 'Send an email to {n} about {s} saying {b}'])
    a = {'to': to, 'body': body}
    if 'about' in q:
        a['subject'] = subj
    return q.format(n=to, b=body, s=subj), a


def gen_call(r):
    to = r.choice(NAMES)
    return r.choice(['Call {n}', 'Ring {n}', 'Phone {n} please', 'Give {n} a call']).format(n=to), {'to': to}


def gen_navigate(r):
    d = r.choice(PLACES + TOWNS)
    mode = r.choice([None, 'walking', 'driving', 'transit', 'cycling'])
    words = {'walking': 'walking', 'driving': 'driving', 'transit': 'by bus', 'cycling': 'by bike'}
    q = (f'Directions to {d} {words[mode]}' if mode else
         r.choice(['Take me to {d}', 'Navigate to {d}', 'How do I get to {d}? Start directions']).format(d=d))
    a = {'destination': d}
    if mode:
        a['mode'] = mode
    return q, a


def gen_event(r):
    title, when = r.choice(['dentist', 'team lunch', 'yoga class', 'parents evening', 'car service']), r.choice(WHEN)
    q = r.choice(['Put {t} in my calendar {w}', 'Add {t} {w} to my calendar', 'Schedule {t} {w}'])
    return q.format(t=title, w=when), {'title': title, 'when': when}


def gen_calendar(r):
    when = r.choice(['today', 'tomorrow', 'Friday', 'this week', 'next week'])
    return r.choice(['What\'s on my calendar {w}?', 'Do I have anything {w}?',
                     'What meetings have I got {w}']).format(w=when), {'when': when}


def gen_play(r):
    s = r.choice(SONGS)
    return r.choice(['Play {s}', 'Put on {s}', 'I want to listen to {s}']).format(s=s), {'query': s}


def gen_media(r):
    return r.choice([('Pause the music', {'command': 'pause'}), ('Next song', {'command': 'skip'}),
                     ('Skip this track', {'command': 'skip'}), ('Go back 30 seconds', {'command': 'back', 'seconds': 30}),
                     ('Jump forward a minute', {'command': 'forward', 'seconds': 60}),
                     ('What song is this?', {'command': 'what'}), ('Resume', {'command': 'play'})])


def gen_phone_setting(r):
    return r.choice([('Turn on the torch', {'setting': 'torch', 'on': True}),
                     ('Flashlight off', {'setting': 'torch', 'on': False}),
                     ('Volume up', {'setting': 'volume', 'change': 'up'}),
                     ('Mute the phone', {'setting': 'volume', 'change': 'mute'}),
                     ('Put the phone on vibrate', {'setting': 'ringer', 'change': 'vibrate'}),
                     ('Turn on do not disturb', {'setting': 'dnd', 'on': True}),
                     ('Set brightness to 40 percent', {'setting': 'brightness', 'level': 40}),
                     ('Switch Wi-Fi off', {'setting': 'wifi', 'on': False})])


def gen_convert(r):
    n, f, t = r.choice(UNITS)
    return r.choice(['Convert {n} {f} to {t}', 'How many {t} is {n} {f}?', '{n} {f} in {t}']).format(
        n=n, f=f, t=t), {'amount': n, 'from': f, 'to': t}


def gen_calculate(r):
    a, b, c = r.randint(12, 99), r.randint(3, 40), r.randint(2, 9)
    q, e = r.choice([(f"What's {a} times {b} plus {c}?", f'{a}*{b}+{c}'),
                     (f'Work out {a} divided by {c}', f'{a}/{c}'),
                     (f'What is {b}% of {a * 10}?', f'{b}%*{a * 10}')])
    return q, {'expression': e}


def gen_time_in(r):
    p = r.choice(TOWNS + COUNTRIES)
    return r.choice(['What time is it in {p}?', 'Time in {p} right now', 'Is it late in {p} now?']).format(p=p), {'place': p}


def gen_translate(r):
    lang = r.choice(LANGS)
    text = r.choice(['where is the train station', 'thank you very much', 'two coffees please',
                     'I am allergic to nuts'])
    return r.choice(['How do you say "{t}" in {l}?', 'Translate "{t}" into {l}']).format(t=text, l=lang), {'text': text, 'to': lang}


def gen_remember(r):
    fact = r.choice(['my locker number is 214', 'I parked on level 3', 'my niece is called Ada',
                     'I\'m allergic to penicillin', 'the wifi password at the cabin is on the fridge'])
    return r.choice(['Remember that {f}', 'Note for later: {f}, keep it in mind', 'Please remember {f}']).format(f=fact), {'do': 'remember', 'fact': fact}


def gen_weather(r):
    p, d = r.choice([None] + TOWNS), r.choice(['today', 'tomorrow', 'Saturday'])
    q = f'What\'s the weather in {p} {d}?' if p else f'Will it rain {d}?'
    a = {'day': d}
    if p:
        a['place'] = p
    return q, a


def gen_contact(r):
    n = r.choice(NAMES)
    return r.choice(['What\'s {n}\'s number?', 'Give me {n}\'s email', 'Have I got {n} in my contacts?']).format(n=n), {'name': n}


def gen_open_app(r):
    a = r.choice(APPS)
    return r.choice(['Open {a}', 'Launch {a}', 'Bring up {a}']).format(a=a), {'name': a.replace('the ', '')}


def gen_health(r):
    w, q = r.choice([('steps', 'How many steps have I done {d}?'), ('sleep', 'How did I sleep {d}?'),
                     ('heart_rate', 'What was my heart rate {d}?')])
    d = r.choice(['today', 'last night', 'this week', 'yesterday'])
    return q.format(d=d), {'what': w, 'when': d}


def gen_note(r):
    t = r.choice(['ideas for the garden: raised beds and a bench', 'gift list: book for Jo, scarf for Mum'])
    return r.choice(['Make a note: {t}', 'Write a new note saying {t}']).format(t=t), {'do': 'new', 'text': t}


def gen_todo(r):
    t = r.choice(['stamps', 'batteries', 'dog food', 'birthday card'])
    q, do = r.choice([('Add {t} to my to-do list', 'add'), ('Tick off {t}', 'done'),
                      ('Take {t} off my list', 'delete')])
    return q.format(t=t), {'do': do, 'title': t}


def gen_sun_moon(r):
    p = r.choice(TOWNS)
    return r.choice([(f'When is sunset in {p}?', {'what': 'sun', 'place': p}),
                     ('What phase is the moon tonight?', {'what': 'moon'}),
                     (f'What time does the sun rise in {p} tomorrow?', {'what': 'sun', 'place': p, 'day': 'tomorrow'})])


def gen_links(r):
    p = r.choice(TOWNS)
    return r.choice([(f'Book a table for Italian food in {p}', {'kind': 'restaurant', 'query': 'Italian food', 'near': p}),
                     (f'Find me a hotel in {p} for tomorrow', {'kind': 'hotel', 'near': p, 'when': 'tomorrow'}),
                     ('Where can I park near here?', {'kind': 'parking'}),
                     ('Find a plumber near me', {'kind': 'service', 'query': 'plumber'})])


# Requests with no tool: the label is the sorter word. Lookups need facts that change.
ANSWER = ['Write a short poem about autumn', 'Explain how vaccines work in simple terms',
          'Give me three ideas for a rainy Sunday', 'What is the difference between weather and climate?',
          'Help me plan a vegetarian dinner for four', 'Rewrite this more politely: send it now',
          'Why is the sky blue?', 'How do I get red wine out of a carpet?', 'Tell me a joke about cats',
          'Summarise the plot of Hamlet in two sentences', 'What does a timer app actually do?']
MEMORY = ['What did {n} say about the holiday?', 'When did I last see {n}?', 'What did I note about {t}?',
          'Where did I put my passport, did I tell you?', 'What was the name of the café I liked in {p}?']
LOOKUP = ['What time does the {p} museum close today?', 'How much is a return train to {p} now?',
          'Who won the football last night?', 'What\'s the price of bitcoin right now?',
          'Is the ring road closed today?', 'What is the current population of {c}?']
NEWS = ['What\'s in the news today?', 'Any headlines about {c}?', 'Latest tech news please']

# Requests a tool's line covers in words but cannot do: the fill's honest way out ({"none": true}).
NONE_ROWS = [('alarm', 'Set an alarm on my partner\'s phone for 7'), ('message', 'Unsend the message I sent to {n}'),
             ('call', 'Record my call with {n}'), ('timer', 'How long have I been running the timer app this week?'),
             ('phone_setting', 'Change my phone\'s ringtone to a song')]
# Requests that only ask whether Sidekick can ({"help": true}).
CAN_ROWS = [('alarm', 'Can you set alarms?'), ('message', 'Are you able to send WhatsApp messages?'),
            ('translate', 'Can you translate a conversation live?'), ('navigate', 'Can you give directions?')]

GENS = {
    'alarm': [gen_alarm, gen_alarm_other], 'timer': [gen_timer], 'reminder': [gen_reminder],
    'message': [gen_message], 'email': [gen_email], 'call': [gen_call], 'navigate': [gen_navigate],
    'event': [gen_event], 'calendar': [gen_calendar], 'play': [gen_play], 'media': [gen_media],
    'phone_setting': [gen_phone_setting], 'convert': [gen_convert], 'calculate': [gen_calculate],
    'time_in': [gen_time_in], 'translate': [gen_translate], 'remember': [gen_remember],
    'weather': [gen_weather], 'contact_number': [gen_contact], 'open_app': [gen_open_app],
    'health': [gen_health], 'note': [gen_note], 'todo_list': [gen_todo], 'sun_moon': [gen_sun_moon],
    'links': [gen_links],
}


def fmt(t, r):
    return t.format(n=r.choice(NAMES), p=r.choice(TOWNS), c=r.choice(COUNTRIES), t=r.choice(TOPICS))


def check_args(spec, args):
    """The template's arguments still fit the app's list: known names, allowed values, required ones."""
    for k, v in args.items():
        a = spec['args'].get(k)
        if a is None:
            return f'unknown argument {k}'
        if a.get('values') and v not in a['values']:
            return f'{k}={v!r} not in {a["values"]}'
    for k, a in spec['args'].items():
        if a.get('required') and k not in args:
            return f'missing required {k}'
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('schemas')
    ap.add_argument('out')
    ap.add_argument('--per-template', type=int, default=40)
    ap.add_argument('--seed', type=int, default=7)
    o = ap.parse_args()
    r = random.Random(o.seed)
    tools = {t['name']: t for t in json.load(open(o.schemas))['tools'] if t['sorter']}
    rows, seen, skipped = [], set(), {}

    def add(q, label, tool, args, kind):
        key = (q.lower(), label)
        if key in seen:
            return
        seen.add(key)
        rows.append({'id': f'syn-{len(rows):05d}', 'q': q, 'label': label, 'tool': tool, 'args': args, 'kind': kind})

    for name, gens in GENS.items():
        if name not in tools:
            print(f'skip {name}: not in the app\'s tool list', file=sys.stderr)
            continue
        for g in gens:
            for _ in range(o.per_template):
                q, args = g(r)
                bad = check_args(tools[name], args)
                if bad:
                    skipped[f'{name}: {bad}'] = skipped.get(f'{name}: {bad}', 0) + 1
                    continue
                add(q, f'do:{name}', name, args, 'fill')
    for word, pool in (('answer', ANSWER), ('memory', MEMORY), ('lookup', LOOKUP), ('news', NEWS)):
        for _ in range(o.per_template * 2):
            add(fmt(r.choice(pool), r), word, None, None, 'route')
    for tool, t in NONE_ROWS:
        if tool in tools:
            for _ in range(3):
                add(fmt(t, r), None, tool, {'none': True}, 'none')
    for tool, t in CAN_ROWS:
        if tool in tools:
            add(t, None, tool, {'help': True}, 'can')

    with open(o.out, 'w') as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
    by = {}
    for row in rows:
        by[row['kind']] = by.get(row['kind'], 0) + 1
    print(f'{len(rows)} rows {by}; {len(GENS)} tools with templates of {len(tools)} the sorter offers')
    for k, n in sorted(skipped.items()):
        print(f'  skipped {n}: {k}', file=sys.stderr)


if __name__ == '__main__':
    main()
