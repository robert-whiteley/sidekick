"""Schema-driven synthetic requests for Sidekick's routing and argument passes.

Every row's label is known by construction: the request is built from a template and the tool's
arguments are filled from the same slot values, so no model decides what is right. A teacher model
(teach.py) may later reword a request; its rewording is kept only when the values still appear.

    python3 -I synth.py SCHEMAS.json OUT.jsonl [--per-template N] [--seed S]

SCHEMAS.json comes from export.ts (the app's own tool list). A template whose tool or argument
is no longer in the app's list is skipped with a warning, so the data follows the app.

--per-template N sets the size: each tool gets up to 2N distinct rows, shared between its
generators (fewer when its templates cannot make that many different sentences), and each sorter
word a multiple of N (ROUTES below).

Each output line: {"id", "q", "label", "tool", "args", "kind"} where label is a sorter word
("answer", "memory", "lookup", "news", "product", "support", "unsafe"), "do:<tool>", or several
words in order for a request that asks several things ("lookup, message", written as the sorter
prompt's own examples write it); args the expected argument object for a tool ({"none": true}
when the request asks something the tool cannot do, {"help": true} when it only asks whether
Sidekick can), and kind one of route, fill, none, can. none and can rows train the argument pass
only: their label is null, since which word the sorter gives them is the app's choice
(bench/llm/fill.ts scores them the same way). Several-word rows are route rows: each step's
arguments are filled later, one tool at a time.

Times in datetime arguments (from, to, since) are worked out from the fixed clock render.ts
writes into the fill prompt (Wed 18 Nov 2026, 09:30), so "yesterday" is 17 Nov.

Everything here is made up: names, places and phrasings. None is copied from bench/ or blind/;
leak_guard.py checks that.
"""

import argparse
import json
import random
import re
import sys

NAMES = ['Sam', 'Priya', 'Lena', 'Tom', 'Aisha', 'Marco', 'Jo', 'Nadia', 'Ben', 'Keiko', 'Ravi',
         'Mum', 'Dad', 'Grandma', 'Oliver', 'Chloe', 'Dev', 'Hana', 'Luis', 'Freya', 'Wren', 'Idris',
         'Mabel', 'Teodor', 'Ines', 'Callum', 'Zofia', 'Kwame', 'Elif', 'Bram', 'Saoirse', 'Anouk',
         'Femi', 'Lior', 'Ottilie', 'Yusuf', 'Rosa', 'Arjun', 'Maeve', 'Tobias']
TOWNS = ['Leeds', 'Porto', 'Kraków', 'Osaka', 'Lyon', 'Galway', 'Bergen', 'Seville', 'Utrecht',
         'Brighton', 'Dundee', 'Graz', 'Bologna', 'Aarhus', 'Cork', 'Toulouse', 'Ghent', 'Tromsø',
         'Valencia', 'Bath', 'Halifax', 'Ljubljana', 'Inverness', 'Nantes', 'Trieste', 'Bendigo']
COUNTRIES = ['Japan', 'Brazil', 'Canada', 'Kenya', 'Norway', 'Mexico', 'India', 'Chile', 'Greece',
             'Portugal', 'Vietnam', 'Ireland', 'Poland', 'Morocco', 'New Zealand', 'Finland']
PLACES = ['the station', 'the library', 'the nearest pharmacy', 'the leisure centre',
          'the airport', 'the hospital', 'the town hall', 'the supermarket', 'the nearest petrol station',
          'Harbour Street', '14 Mill Lane', 'Castle Park', 'the Old Bridge car park', 'the swimming baths',
          'the garden centre', 'the bus depot', 'the farmers market', 'the community hall']
SONGS = ['some jazz', 'lo-fi beats', 'my running playlist', 'the latest episode of my history podcast',
         'calm piano music', 'something by a Brazilian samba band', '80s pop', 'Velvet Harbour',
         'the new album by Mira Solberg', 'rain sounds', 'some sea shanties', 'my chill playlist',
         'the Tiny Histories podcast', 'classical music for studying', 'some old soul records',
         'the Lantern Club', 'a podcast about gardening', 'music for a dinner party']
APPS = ['Spotify', 'Maps', 'the calculator', 'Gmail', 'WhatsApp', 'YouTube', 'Calendar', 'Notes',
        'Instagram', 'Chrome', 'Duolingo', 'Strava', 'Slack', 'Outlook', 'Google Photos', 'the clock app',
        'Waze', 'Netflix', 'the banking app', 'Kindle']
THINGS = ['buy milk', 'water the plants', 'call the garage', 'take my tablets', 'pay the gas bill',
          'book a haircut', 'send the invoice', 'pick up the parcel', 'renew my passport',
          'put the bins out', 'ring the vet', 'collect the dry cleaning', 'move the car',
          'order more printer ink', 'feed next door\'s cat', 'book the MOT', 'text Lena back',
          'return the library books', 'charge the bike', 'check the oven']
TOPICS = ['the trip to Porto', 'the kitchen quote', 'my sister\'s wedding', 'the budget meeting',
          'the house move', 'the garden project', 'Dad\'s surgery', 'the new job', 'the school fees',
          'the car insurance', 'the book club pick', 'the boiler repair']
MSG = ['running ten minutes late', 'can you grab bread on the way home', 'happy birthday!',
       'the meeting moved to 3', 'see you at the café at noon', 'thanks for dinner last night',
       'I\'ll call you after work', 'did you get my email?', 'don\'t forget the tickets',
       'on the bus now, be there in 20', 'can we push lunch to 1:30?', 'good luck today!',
       'the keys are under the mat', 'I\'m outside', 'what time is the match?', 'love you, night night',
       'parking is round the back', 'are we still on for Saturday?']
LANGS = ['Spanish', 'French', 'German', 'Japanese', 'Italian', 'Portuguese', 'Polish', 'Dutch',
         'Greek', 'Turkish', 'Korean', 'Swedish', 'Arabic', 'Czech', 'Vietnamese', 'Hindi']
# Time words as the value (event: "Friday at 3pm"); on() adds the "on" a sentence needs.
WHEN = ['tomorrow at 9', 'Friday at 3pm', 'tonight at 8', 'next Monday at 10am', 'in two hours',
        'the 14th at noon', 'this evening at 6:30', 'Saturday morning', '3 December at 2pm',
        'tomorrow afternoon', 'Thursday at half four', 'next Wednesday at 11', 'in 20 minutes',
        'Sunday at 7pm', 'the 2nd at 9:15', 'tomorrow lunchtime']
DAYS = ['today', 'tomorrow', 'Saturday', 'this weekend', 'next Tuesday', 'Friday', 'this week', 'next week']
WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
          'October', 'November', 'December']

# Clock times as said, and as the alarm tool wants them (HH:MM, 24-hour).
CLOCK = [('7am', '07:00'), ('6:30', '06:30'), ('half past six', '06:30'), ('quarter to eight', '07:45'),
         ('5:15 in the morning', '05:15'), ('noon', '12:00'), ('9 pm', '21:00'), ('ten past seven', '07:10'),
         ('6', '06:00'), ('7:20', '07:20'), ('quarter past five', '05:15'), ('8:45', '08:45'),
         ('half seven', '07:30'), ('6.30am', '06:30'), ('ten to seven', '06:50'), ('11pm', '23:00'),
         ('5 am', '05:00'), ('7:05', '07:05'), ('twenty past six', '06:20'), ('4:40 am', '04:40'),
         ('quarter past nine', '09:15'), ('2pm', '14:00'), ('8 o\'clock', '08:00'), ('5:50', '05:50')]

# Spans worked out from render.ts's clock, Wed 18 Nov 2026 09:30: (said, from, to).
SPANS = [('yesterday', '2026-11-17T00:00', '2026-11-18T00:00'),
         ('today', '2026-11-18T00:00', '2026-11-18T09:30'),
         ('this week', '2026-11-16T00:00', '2026-11-18T09:30'),
         ('last week', '2026-11-09T00:00', '2026-11-16T00:00'),
         ('on Monday', '2026-11-16T00:00', '2026-11-17T00:00'),
         ('last weekend', '2026-11-14T00:00', '2026-11-16T00:00'),
         ('yesterday evening', '2026-11-17T18:00', '2026-11-18T00:00'),
         ('last month', '2026-10-01T00:00', '2026-11-01T00:00'),
         ('since Sunday', '2026-11-15T00:00', '2026-11-18T09:30')]
# Starting points for "since": (said, when).
SINCE = [('8 this morning', '2026-11-18T08:00'), ('Monday', '2026-11-16T00:00'),
         ('yesterday', '2026-11-17T00:00'), ('7am', '2026-11-18T07:00'),
         ('9 last night', '2026-11-17T21:00'), ('the weekend', '2026-11-14T00:00')]


def cap(s):
    return s[:1].upper() + s[1:]


def on(d):
    """The day words as a sentence needs them: "on Friday", but "tomorrow" as it is."""
    return d if re.match(r'(today|tonight|tomorrow|this|next|in |yesterday|last)', d) else 'on ' + d


def pick(r, pairs):
    """One (template, args) pair, args copied so a generator may add to them."""
    t, a = r.choice(pairs)
    return t, dict(a)


# --- Photos, pictures and files ---

STYLES = ['watercolour', 'watercolor', 'sketch', 'cartoon', 'vintage', 'sepia', 'noir', 'comic book',
          'oil painting', 'pop art']
COLOURS = ['blue', 'pale pink', 'dark green', 'yellow', 'light grey', 'navy', 'purple', 'orange', 'teal']
OBJECTS = ['bin', 'man in the red coat', 'lamp post', 'car behind me', 'photobomber', 'power lines',
           'sign on the left', 'bird in the corner', 'scaffolding']


def gen_edit_photo(r):
    i = r.choice(['this photo', 'the picture', 'it', 'this pic', 'the photo I just sent', 'this image',
                  'my photo', 'the shot'])
    c, o, s, d = r.choice(COLOURS), r.choice(OBJECTS), r.choice(STYLES), r.randint(2, 9)
    t, a = pick(r, [
        ('Rotate {i} 90 degrees clockwise', {'op': 'rotate', 'degrees': 90}),
        ('Turn {i} a quarter turn to the right', {'op': 'rotate', 'degrees': 90}),
        ('rotate {i} anticlockwise', {'op': 'rotate', 'degrees': -90}),
        ('Rotate {i} counterclockwise by 90', {'op': 'rotate', 'degrees': -90}),
        ('{i} is upside down, spin it round 180', {'op': 'rotate', 'degrees': 180}),
        ('Rotate {i} 180 degrees', {'op': 'rotate', 'degrees': 180}),
        ('Flip {i} horizontally', {'op': 'flip', 'direction': 'horizontal'}),
        ('Mirror {i} left to right', {'op': 'flip', 'direction': 'horizontal'}),
        ('Flip {i} vertically', {'op': 'flip', 'direction': 'vertical'}),
        ('Flip {i} top to bottom', {'op': 'flip', 'direction': 'vertical'}),
        ('Crop {i} to a square', {'op': 'crop', 'shape': 'square'}),
        ('Make {i} square for my profile', {'op': 'crop', 'shape': 'square'}),
        ('Crop {i} to 16:9', {'op': 'crop', 'shape': '16:9'}),
        ('Crop {i} to 9:16 for my story', {'op': 'crop', 'shape': '9:16'}),
        ('Crop {i} 4:3', {'op': 'crop', 'shape': '4:3'}),
        ('crop {i} to 3:4 portrait', {'op': 'crop', 'shape': '3:4'}),
        ('Crop {i} tighter', {'op': 'crop', 'shape': 'tighter'}),
        ('Make {i} black and white', {'op': 'grayscale'}),
        ('Turn {i} greyscale', {'op': 'grayscale'}),
        ('Make {i} grayscale', {'op': 'grayscale'}),
        ('Take the colour out of {i}', {'op': 'grayscale'}),
        ('Brighten {i} up a bit', {'op': 'enhance'}),
        ('{i} is too dark, enhance it', {'op': 'enhance'}),
        ('Enhance {i}', {'op': 'enhance'}),
        ('Touch up {i} so it looks less dull', {'op': 'enhance'}),
        ('Remove the background from {i}', {'op': 'background', 'mode': 'remove'}),
        ('Cut out the background of {i}', {'op': 'background', 'mode': 'remove'}),
        ('Give {i} a white background', {'op': 'background', 'mode': 'white'}),
        ('Put a plain white background behind {i}', {'op': 'background', 'mode': 'white'}),
        ('Make the background of {i} {c}', {'op': 'background', 'mode': 'color', 'color': c}),
        ('Change the background on {i} to {c}', {'op': 'background', 'mode': 'color', 'color': c}),
        ('Blur the background of {i}', {'op': 'background', 'mode': 'blur'}),
        ('Give {i} a blurry background', {'op': 'background', 'mode': 'blur'}),
        ('Erase the {o} from {i}', {'op': 'erase'}),
        ('Get rid of the {o} in {i}', {'op': 'erase'}),
        ('Remove the {o} from {i}', {'op': 'erase'}),
        ('Upscale {i}', {'op': 'upscale'}),
        ('Make {i} higher resolution', {'op': 'upscale'}),
        ('Make {i} bigger without it going blurry', {'op': 'upscale'}),
        ('Turn {i} into a sticker', {'op': 'sticker'}),
        ('Make a sticker out of {i}', {'op': 'sticker'}),
        ('Straighten {i}', {'op': 'straighten'}),
        ('{i} is a bit wonky, straighten it', {'op': 'straighten'}),
        ('Straighten {i} by {d} degrees', {'op': 'straighten', 'degrees': d}),
        ('Give {i} a {s} look', {'op': 'style', 'style': s}),
        ('Apply a {s} style to {i}', {'op': 'style', 'style': s}),
        ('Restyle {i} as {s}', {'op': 'style', 'style': s}),
        ('Make {i} look {s}', {'op': 'style', 'style': s}),
    ])
    return cap(t.format(i=i, c=c, o=o, s=s, d=d)), a


def gen_lens_search(r):
    th = r.choice(['trainers', 'lamp', 'plant', 'building', 'train', 'jacket', 'bird', 'chair', 'castle',
                   'watch', 'mushroom', 'sofa', 'statue', 'handbag', 'bridge'])
    return cap(r.choice([
        'Reverse image search this photo', 'Use Google Lens on this picture',
        'Search the web for the {t} in this picture', 'Look this {t} up with Lens',
        'Which {t} is this? Search it with Lens', 'Where can I buy the {t} in this photo?',
        'Run a Lens search on the {t} in my picture', 'google this image',
        'Find pictures like this one online', 'Search online for the {t} in this pic',
        'Find out online what {t} this is from the photo', 'Put this photo through Google Lens',
    ]).format(t=th)), {}


SUBJECTS = ['a fox in a red scarf', 'a lighthouse on a stormy night', 'a cat reading a newspaper',
            'a castle made of cheese', 'two robots playing chess', 'a mountain lake at sunrise',
            'a dragon asleep on a pile of books', 'a tiny village under the sea', 'a hedgehog riding a bicycle',
            'a cosy café in the rain', 'an owl wearing glasses', 'a treehouse in autumn',
            'a penguin surfing', 'a busy market in the snow', 'a giant snail in a city street',
            'a garden full of glowing mushrooms', 'a sleepy bear in pyjamas', 'a spaceship over a wheat field']
DRAW_STYLES = [('in watercolour', 'watercolour'), ('as a cartoon', 'cartoon'), ('as a photo', 'photo'),
               ('in pixel art', 'pixel art'), ('as an oil painting', 'oil painting'),
               ('in a comic book style', 'comic book style'), ('as a pencil sketch', 'pencil sketch'),
               ('in watercolor', 'watercolor'), ('in a realistic photo style', 'realistic photo'),
               ('like a children\'s book illustration', 'children\'s book illustration')]


def gen_make_picture(r):
    s = r.choice(SUBJECTS)
    st, sv = r.choice(DRAW_STYLES) if r.random() < 0.6 else ('', '')
    prompt = f'{s}, {sv}' if sv else s
    if r.random() < 0.3:
        t = r.choice(['Make a short video of {s} {st}', 'Animate {s} {st}', 'Create an animation of {s} {st}',
                      'Make a {n} second clip of {s} {st}', 'I want a little video of {s} {st}',
                      'Generate a video: {s} {st}'])
        return cap(t.format(s=s, st=st, n=r.choice([5, 8, 10])).strip()), {'kind': 'video', 'prompt': prompt}
    t = r.choice(['Draw {s} {st}', 'Draw me {s} {st}', 'Make a picture of {s} {st}', 'Create an image of {s} {st}',
                  'Paint {s} {st}', 'I want a drawing of {s} {st}', 'Could you draw {s} {st}',
                  'Generate a picture of {s} {st}', 'Make me an image: {s} {st}', 'Draw a picture of {s} {st}'])
    return cap(t.format(s=s, st=st).strip()), {'prompt': prompt}


FILE_THINGS = ['boiler manual', 'car insurance certificate', 'gym timetable', 'wifi router sticker',
               'parking permit', 'tenancy agreement', 'bank statement', 'vaccination record',
               'concert tickets', 'wedding invitation', 'payslip', 'train ticket', 'dog\'s vet record',
               'passport', 'warranty card', 'council tax letter', 'school letter', 'water bill']
TYPE_WORDS = [('photo', 'photo'), ('picture', 'photo'), ('screenshot', 'photo'), ('pic', 'photo'),
              ('PDF', 'file'), ('document', 'file'), ('file', 'file'), ('scan', 'file')]
SEVERAL = ['electricity bills', 'payslips', 'taxi receipts', 'phone bills', 'hotel invoices',
           'gas bills', 'parking fines', 'bank statements', 'fuel receipts']


def gen_find_on_phone(r):
    w = r.choice(FILE_THINGS)
    tw, tv = r.choice(TYPE_WORDS)
    k = r.randrange(7)
    if k == 0:
        t = r.choice(['Find the {tw} of my {w} on my phone', 'Dig out the {tw} of the {w}',
                      'Where is that {tw} of my {w}? It\'s on the phone somewhere',
                      'Show me the {tw} of my {w}', 'Find my {w} {tw}'])
        return cap(t.format(tw=tw, w=w)), {'what': w, 'type': tv}
    if k == 1:
        t = r.choice(['Search my gallery for the {w}', 'Find the {w} in my photos', 'Look through my pictures for the {w}'])
        return t.format(w=w), {'what': w, 'type': 'photo'}
    if k == 2:
        t = r.choice(['Look in my files for the {w}', 'Find the {w} in my documents', 'Search my downloads for the {w}'])
        return t.format(w=w), {'what': w, 'type': 'file'}
    if k == 3:
        t = r.choice(['Find my {w} on the phone', 'Where\'s my {w} saved on here?', 'Pull up my {w} from the phone',
                      'What does my {w} say? It\'s saved on my phone'])
        return cap(t.format(w=w)), {'what': w}
    if k == 4:
        t = r.choice(['Find the latest {w} {tw}', 'Show me the most recent {tw} of the {w}',
                      'Open the newest {w} {tw} on my phone', 'Get the last {w} {tw} I saved'])
        return cap(t.format(tw=tw, w=w)), {'what': w, 'type': tv, 'newest': True}
    p = r.choice(SEVERAL)
    t = r.choice(['Add up the totals on my {p}', 'Which of my {p} is the biggest?', 'Compare the {p} saved on my phone',
                  'How much did my last three {p} come to altogether?', 'Which of the {p} on my phone is the most expensive?'])
    return cap(t.format(p=p)), {'what': p, 'several': True}


def gen_trending(r):
    a = r.choice(['What\'s trending', 'What\'s going viral', 'What are people talking about', 'What are the most read stories',
                  'What\'s hot online', 'Show me what\'s trending', 'What are the top trending topics', 'Which articles are most read'])
    b = r.choice([' right now', ' today', ' at the moment', ' on the internet', ' online this morning', ''])
    return a + b + ('?' if a.startswith('W') else ''), {}


def gen_last_photo(r):
    x = r.choice(['mushroom', 'bird', 'car', 'flower', 'building', 'dog', 'cake', 'jumper', 'insect'])
    return cap(r.choice([
        'Describe the picture I sent you a moment ago', 'That photo I just sent, is the {x} in it any good?',
        'How many people can you count in the picture I just took?', 'What kind of {x} is in the photo I sent earlier?',
        'Read out the writing in the picture I just sent', 'Look at the last photo I took, is that a {x}?',
        'Is the {x} in my last picture in focus?', 'The sign in the photo I took, what does it say?',
        'Tell me about the {x} in the shot I just sent', 'in the pic I just sent you, what is the {x} doing',
        'Anything wrong with the {x} in the photo I just took?', 'The picture I just snapped, what\'s the {x} made of?',
        'Going back to the photo I sent, how old does the {x} look?',
    ]).format(x=x)), {}


def gen_show_saved(r):
    page = r.choice(['people', 'facts', 'todos', 'notes', 'timeline', 'saved'])
    if r.random() < 0.5:
        word = {'people': 'people', 'facts': 'facts', 'todos': 'to-dos', 'notes': 'notes', 'timeline': 'timeline',
                'saved': 'saved items'}[page]
        return r.choice(['Open the {w} page in Memory', 'Show me the Memory {w} page', 'Go to {w} in your Memory pages',
                         'Take me to the {w} you\'ve saved in Memory', 'Bring up the {w} page of your memory']).format(w=word), {'page': page}
    t = r.choice({
        'people': ['Show me the people you have saved', 'Open the people page in Memory', 'Who is on your people page?',
                   'List the people in your memory', 'show the people page'],
        'facts': ['What facts have you saved about me?', 'Show what you know about me', 'Open my facts page',
                  'Show the facts in your memory', 'List the facts you keep about me'],
        'todos': ['Show the to-dos page in Memory', 'Open the to-dos you saved in Memory', 'Go to the Memory to-dos page'],
        'notes': ['Show the notes page in Memory', 'Open your saved notes page', 'Take me to the notes in Memory'],
        'timeline': ['Show me my timeline', 'Open the timeline in Memory', 'Let me see the timeline page',
                     'Bring up my Memory timeline'],
        'saved': ['Show my saved items', 'Open the saved page', 'What things have I saved with you?',
                  'Show everything I asked you to keep', 'Open Memory on the saved items'],
    }[page])
    return t, {'page': page}


def gen_recap(r):
    k = r.randrange(5)
    if k == 0:
        sp, f, to = r.choice(SPANS)
        t = r.choice(['Recap {s}', 'Summarise {s} for me', 'Give me a rundown of {s}', 'Quick summary of what I did {s}',
                      'Can I get a recap of {s}', 'Sum up {s} for me', 'Summarize {s}', 'Give me a recap of {s} please'])
        return cap(t.format(s=sp)), {'from': f, 'to': to}
    if k == 1:
        tp = r.choice(TOPICS)
        t = r.choice(['Recap everything about {t}', 'Summarise what we\'ve said about {t}', 'Give me a recap on {t}',
                      'Where are we with {t}? Sum it up', 'Pull together what I know about {t}',
                      'Summary of {t} so far please'])
        return cap(t.format(t=tp)), {'topic': tp}
    if k == 2:
        tp = r.choice(TOPICS)
        sp, f, to = r.choice(SPANS[:6])
        return cap(r.choice(['Recap {t} from {s}', 'What happened with {t} {s}? Summarise it']).format(t=tp, s=sp)), \
            {'topic': tp, 'from': f, 'to': to}
    if k == 3:
        return r.choice(['What were the action items from that meeting?', 'Summarise the meeting I just had',
                         'Notes from that conversation please', 'What did we agree in the meeting?',
                         'Give me the decisions and to-dos from the call', 'Write up the meeting we just had',
                         'What were the takeaways from that chat?']), {'meeting': True}
    m = r.choice(['budget', 'planning', 'design review', 'parents association', 'quarterly', 'kickoff', 'marketing',
                  'residents', 'project'])
    t = r.choice(['What did we decide in the {m} meeting?', 'Give me the action points from the {m} meeting',
                  'Summarise the {m} meeting', 'Notes from the {m} meeting please', 'What came out of the {m} meeting?'])
    return t.format(m=m), {'meeting': True, 'topic': m}


RESEARCH_TOPICS = ['whether solar panels pay off in Scotland', 'how to start keeping bees', 'the history of the Hanseatic League',
                   'cheap ways to insulate an old house', 'the best beginner sewing machines', 'how microplastics affect rivers',
                   'what makes sourdough rise', 'four-day working weeks', 'raising chickens in a small garden',
                   'how heat pumps work in cold climates', 'the health effects of night shifts', 'rewilding projects in Europe']
COMPARISONS = ['electric versus hybrid cars for city driving', 'heat pumps compared with gas boilers',
               'renting versus buying in Bristol', 'the main e-readers on the market', 'the big three budget airlines',
               'standing desks against normal desks', 'index funds versus savings accounts']
NEWSY = ['the rail strike', 'the bird flu outbreak', 'the new EU battery rules', 'the drought in Spain',
         'the ferry company takeover', 'the latest Mars mission']


def gen_research(r):
    k = r.randrange(4)
    if k == 0:
        tp = r.choice(RESEARCH_TOPICS)
        t = r.choice(['Research {t}', 'Do some research on {t}', 'Can you research {t} and give me a report',
                      'Look into {t} and write it up with sources', 'I\'d like a research report on {t}',
                      'research {t} for me'])
        return cap(t.format(t=tp)), {'topic': tp}
    if k == 1:
        tp = r.choice(COMPARISONS + RESEARCH_TOPICS)
        t = r.choice(['Do a deep dive on {t}', 'Write me a detailed report on {t}', 'Research {t} in depth',
                      'Thorough research on {t} please, check lots of sources', 'Analyse {t} properly, in detail'])
        return cap(t.format(t=tp)), {'topic': tp, 'deep': True}
    if k == 2:
        tp = r.choice(RESEARCH_TOPICS)
        t = r.choice(['Quick research on {t}, nothing long', 'Do a short bit of research on {t}',
                      'Research {t} but keep it brief'])
        return t.format(t=tp), {'topic': tp, 'deep': False}
    tp = r.choice(NEWSY)
    t = r.choice(['Research the latest on {t} and give me a report', 'Look into what\'s happened recently with {t}, with sources',
                  'Research recent developments in {t}'])
    return t.format(t=tp), {'topic': tp, 'news': True}


# --- Messages, mail and calls ---

def gen_message(r):
    to, text = r.choice(NAMES), r.choice(MSG)
    k = r.randrange(6)
    if k == 0:
        app, t = r.choice([('whatsapp', 'WhatsApp {n}: {m}'), ('whatsapp', 'Send {n} a WhatsApp saying {m}'),
                           ('telegram', 'Send a Telegram to {n}: {m}'), ('signal', 'Send {n} a Signal message: {m}'),
                           ('sms', 'Send an SMS to {n} saying {m}'), ('sms', 'Send {n} a normal text message: {m}'),
                           ('whatsapp', 'Tell {n} on WhatsApp {m}'), ('telegram', 'Message {n} on Telegram: {m}')])
        return t.format(n=to, m=text), {'to': to, 'text': text, 'app': app}
    if k == 1:
        at = r.choice(['6pm', 'tomorrow morning', '8 tonight', 'midday', '7:30 tomorrow'])
        t = r.choice(['Schedule a text to {n} for {a}: {m}', 'At {a}, text {n} {m}', 'Send {n} this at {a}: {m}'])
        return cap(t.format(n=to, a=at, m=text)), {'to': to, 'text': text, 'at': at}
    if k == 2:
        att, t = r.choice([('this', 'Send {n} this photo and say {m}'), ('last', 'Send my last photo to {n} with the message {m}'),
                           ('found', 'Text {n} the file you just found, saying {m}'),
                           ('pick', 'Send {n} a picture, I\'ll choose which, and say {m}'),
                           ('last', 'Message {n} my latest pic with {m}')])
        return t.format(n=to, m=text), {'to': to, 'text': text, 'attach': att}
    if k == 3:
        o = r.choice([x for x in NAMES if x != to and x not in ('Mum', 'Dad', 'Grandma')])
        t = r.choice(['Send {n} {o}\'s number', 'Text {n} the number for {o}', 'Share {o}\'s number with {n} by text'])
        return t.format(n=to, o=o), {'to': to, 'text': f'Here\'s {o}\'s number', 'with_contact': o}
    t = r.choice(['Text {n} {m}', 'Send {n} a message saying {m}', 'Message {n}: {m}', 'Drop {n} a text: {m}',
                  'Send a message to {n}: {m}', 'text {n} saying {m}', 'Shoot {n} a quick message, {m}',
                  'Tell {n} by text: {m}', 'Let {n} know by message: {m}'])
    return cap(t.format(n=to, m=text)), {'to': to, 'text': text}


MAILS = [('the report', 'the report is attached and ready for review'),
         ('Friday', 'I can\'t make Friday, can we move it to Monday'),
         ('the invoice', 'please send the invoice for October'),
         ('the leak', 'the bathroom ceiling is leaking again, can someone come out this week'),
         ('the party', 'we\'d love to come to the party, count us in'),
         ('my holiday', 'I\'m off from the 3rd to the 10th, back on the 11th'),
         ('the deposit', 'could you confirm you received the deposit'),
         ('tomorrow\'s session', 'I\'ll be ten minutes late tomorrow'),
         ('the quote', 'thanks for the quote, we\'d like to go ahead')]
ADDRESSES = ['jo.baker@example.com', 'office@example.org', 'bookings@example.net', 'kwame.a@example.com']


def gen_email(r):
    to = r.choice(NAMES + ADDRESSES)
    subj, body = r.choice(MAILS)
    k = r.randrange(5)
    if k == 0:
        t = r.choice(['Send an email to {n} about {s} saying {b}', 'Email {n} with the subject {s}: {b}',
                      'Email {n} re {s}, say {b}'])
        return t.format(n=to, s=subj, b=body), {'to': to, 'subject': subj, 'body': body}
    if k == 1:
        att, t = r.choice([('this', 'Email this to {n} and say {b}'), ('last', 'Email my last photo to {n} saying {b}'),
                           ('found', 'Email {n} the document you just found, saying {b}'),
                           ('pick', 'Email {n} a file I\'ll pick and say {b}')])
        return t.format(n=to, b=body), {'to': to, 'body': body, 'attach': att}
    if k == 2:
        at = r.choice(['tomorrow at 8', 'Monday morning', '9am', 'tonight at 10'])
        return r.choice(['Send {n} an email {a} saying {b}', 'Email {n} at {a}: {b}']).format(n=to, a=at, b=body), \
            {'to': to, 'body': body, 'at': at}
    t = r.choice(['Email {n} that {b}', 'Write to {n} by email: {b}', 'Shoot {n} an email: {b}', 'Send {n} an email: {b}',
                  'email {n} saying {b}', 'Drop {n} an email to say {b}'])
    return cap(t.format(n=to, b=body)), {'to': to, 'body': body}


def gen_call(r):
    if r.random() < 0.2:
        num = r.choice(['07700 900318', '0161 496 0752', '555 0147', '+44 7700 900412', '020 7946 0321'])
        return r.choice(['Dial {n}', 'Call {n}', 'Ring {n} for me', 'Put a call through to {n}']).format(n=num), {'to': num}
    to = r.choice(NAMES)
    return r.choice(['Call {n}', 'Ring {n}', 'Phone {n} please', 'Get {n} on the phone', 'call {n} now',
                     'I need to speak to {n}, call them', 'Put a call through to {n}', 'Start a phone call with {n}',
                     'Dial {n} for me', 'Ring {n} on their mobile', 'Can you get me through to {n}']).format(n=to), {'to': to}


def gen_draft(r):
    d = r.choice(['the draft', 'that email', 'the message', 'the draft email', 'the text you wrote', 'that message draft'])
    k = r.random()
    if k < 0.25:
        return r.choice(['Send {d}', 'Yes, send {d}', '{d} looks good, send it', 'Go ahead and send {d}', 'Perfect, send {d} off',
                         'All fine, send {d} now', 'Send it', 'That\'s right, send it as it is']).format(d=d).capitalize(), {'do': 'send'}
    if k < 0.45:
        return r.choice(['Cancel {d}', 'Don\'t send {d}, cancel it', 'Scrap {d}', 'Bin {d}', 'Actually, forget {d}',
                         'I\'ve changed my mind, cancel {d}', 'Delete {d} without sending']).format(d=d).capitalize(), {'do': 'cancel'}
    n, body = r.choice(NAMES), r.choice(MSG)
    day = r.choice(WEEKDAYS + ['tomorrow', 'today'])
    said, hm, half = r.choice([('half past four', '4:30', None), ('3pm', '3:00', 'pm'), ('quarter to ten', '9:45', None),
                               ('9 in the morning', '9:00', 'am'), ('7:15', '7:15', None), ('noon', '12:00', 'pm'),
                               ('ten past six in the evening', '6:10', 'pm'), ('8:30 am', '8:30', 'am'), ('11', '11:00', None)])
    tm = {'time': hm, **({'ampm': half} if half else {})}
    subj = r.choice(['Invoice for March', 'Saturday plans', 'Quote for the fence', 'Minutes from Tuesday', 'Your booking'])
    title = r.choice(['Team catch-up', 'Coffee with Wren', 'Budget review', 'Flat viewing', 'Physio'])
    place = r.choice(['Room 4B', 'the Olive Tree', 'the community hall', 'Castle Park', 'the Graz office'])
    t, a = pick(r, [
        ('Send it to {n} instead', {'to': n}), ('Actually it should go to {n}', {'to': n}), ('Not them, {n}', {'to': n}),
        ('Make it for {n}, not who you put', {'to': n}), ('Change who it goes to: {n}', {'to': n}),
        ('Say "{b}" instead', {'text': body}), ('Change the wording to "{b}"', {'text': body}),
        ('Make it say {b}', {'text': body}),
        ('Make the subject {su}', {'subject': subj}), ('Change the subject line to {su}', {'subject': subj}),
        ('Move it to {dy}', {'day': day.lower()}), ('Make it {dy} instead', {'day': day.lower()}),
        ('Change the time to {tm}', tm), ('Make it {tm}', tm), ('No, at {tm}', tm), ('It should be {tm}, not then', tm),
        ('Make it {dy} at {tm}', {'day': day.lower(), **tm}), ('Push it to {tm} on {dy}', {'day': day.lower(), **tm}),
        ('Call it {ti}', {'title': title}), ('Rename it to {ti}', {'title': title}),
        ('Hold it at {pl} instead', {'place': place}), ('The place should be {pl}', {'place': place}),
        ('Call it {ti} and hold it at {pl}', {'title': title, 'place': place}),
    ])
    q = t.format(n=n, b=body, su=subj, dy=day if day in WEEKDAYS else day, tm=said, ti=title, pl=place)
    return cap(q).replace('on today', 'today').replace('on tomorrow', 'tomorrow'), {'do': 'change', **a}


def gen_card(r):
    c = r.choice(['the card', 'the card that\'s waiting', 'the confirmation card', 'the card on screen', 'that card',
                  'the card asking for my OK'])
    if r.random() < 0.5:
        return r.choice(['Yes to {c}', 'Go ahead with {c}', 'Approve {c}', 'OK, confirm {c}', 'Accept {c}', 'Say yes to {c}',
                         '{c} is fine, go ahead']).format(c=c).capitalize(), {'do': 'yes'}
    return r.choice(['No to {c}', 'Reject {c}', 'Cancel {c}', 'Don\'t go ahead with {c}', 'Decline {c}', 'Stop, say no to {c}',
                     'Drop {c}']).format(c=c).capitalize(), {'do': 'no'}


REPLIES = ['sounds good, see you then', 'I\'m running late, sorry', 'yes please', 'no worries',
           'I\'ll call you tonight', 'can\'t make it, next week?', 'thanks, got it', 'love that idea',
           'on my way', 'let me check and get back to you', 'congrats!', 'that works for me']


def gen_reply_message(r):
    rep, n = r.choice(REPLIES), r.choice(NAMES)
    if r.random() < 0.4:
        t = r.choice(['Reply to {n}: {r}', 'Reply to {n}\'s message saying {r}', 'Write back to {n}: {r}',
                      'Answer {n}\'s message with {r}'])
        return t.format(n=n, r=rep), {'text': rep, 'to': n}
    t = r.choice(['Reply {r}', 'Reply saying {r}', 'Write back {r}', 'Answer that with "{r}"', 'Respond: {r}',
                  'reply with {r}', 'Send a reply: {r}'])
    return t.format(r=rep), {'text': rep}


def gen_read_messages(r):
    if r.random() < 0.5:
        n = r.choice(NAMES)
        return r.choice(['Read me the latest from {n}', 'Read {n}\'s messages', 'Read out what {n} wrote on WhatsApp',
                         'Any new chats from {n}?', 'What has {n} messaged me?', 'Read my chat with {n}']).format(n=n), {'from': n}
    return r.choice(['Read my messages', 'Read out my WhatsApp messages', 'Any new chats?', 'What messages have I got?',
                     'Go through my unread chats', 'Read out my latest messages', 'read my whatsapps',
                     'Read me my new messages']), {}


def gen_clipboard(r):
    if r.random() < 0.5:
        v = r.choice(['Summarise', 'Explain', 'Simplify', 'Shorten', 'Check the spelling in', 'Give me the gist of', 'Proofread'])
        o = r.choice(['what I copied', 'the text I just copied', 'my clipboard', 'the paragraph I copied', 'the copied text'])
        return f'{v} {o}', {}
    return r.choice(['Summarise what I copied', 'Explain the text on my clipboard', 'What does the bit I just copied mean?',
                     'Translate what I copied into {l}', 'Make sense of the paragraph I copied', 'Give me the gist of my clipboard',
                     'Shorten the text I copied', 'Summarize the text I just copied', 'Explain what I\'ve copied in simple words',
                     'Is the thing I copied written correctly?']).format(l=r.choice(LANGS)), {}


def gen_texts(r):
    s = r.choice(NAMES + ['the bank', 'the GP surgery', 'the garage', 'the delivery company'])
    d = r.choice(['today', 'yesterday', 'this morning', 'last night'])
    x = r.choice(['booking reference', 'verification code', 'delivery slot', 'appointment time', 'tracking number'])
    t, a = pick(r, [
        ('Read my last text', {'last': True}), ('What was the last SMS I got?', {'last': True}),
        ('Read me the most recent text message', {'last': True}),
        ('Any unread texts?', {'unread': True}), ('Read my new text messages', {'unread': True}),
        ('Read texts from {s}', {'from': s}), ('Did {s} text me?', {'from': s}), ('Read out the SMS from {s}', {'from': s}),
        ('Find the text with my {x}', {'about': x}), ('What\'s the {x} in my texts?', {'about': x}),
        ('Check my texts for the {x}', {'about': x}),
        ('When is my parcel coming? Check my texts', {'about': 'parcel'}),
        ('What texts came in {d}?', {'when': d}), ('Read the texts from {s} {d}', {'from': s, 'when': d}),
    ])
    a = {k: (v.format(s=s, x=x, d=d) if isinstance(v, str) else v) for k, v in a.items()}
    return t.format(s=s, x=x, d=d), a


def gen_calls(r):
    n, d = r.choice(NAMES), r.choice(['today', 'yesterday', 'this morning', 'on Sunday', 'last night'])
    dv = d[3:] if d.startswith('on ') else d
    t, a = pick(r, [
        ('Show who has phoned me {d}', {'when': dv}), ('List the calls I got {d}', {'when': dv}),
        ('Any calls I didn\'t pick up?', {'missed': True}), ('Show my missed calls from {d}', {'missed': True, 'when': dv}),
        ('Has {n} tried ringing me?', {'from': n}), ('Did {n} phone me {d}?', {'from': n, 'when': dv}),
        ('Open my call log', {}), ('Who was the last person to phone me?', {}), ('Missed calls from {n}, any?', {'from': n, 'missed': True}),
        ('Check my call history for {d}', {'when': dv}),
    ])
    return t.format(n=n, d=d), a


def gen_call_back(r):
    v = r.choice(['Call back', 'Ring back', 'Phone back', 'Return the call to', 'Get me back on the phone with', 'Dial back'])
    w = r.choice(['whoever just called', 'the last caller', 'the number that just rang', 'the person who rang a minute ago',
                  'whoever called me last', 'that missed call', 'the last person who phoned'])
    return r.choice(['{v} {w}', '{v} {w} please', 'I missed that, {v2} {w}', 'Quick, {v2} {w}']).format(v=v, v2=v.lower(), w=w), {}


# --- Calendar, reminders, to-dos, routines ---

EVENTS = [('the budget meeting', 'budget'), ('my dentist appointment', 'dentist'), ('the book club', 'book club'),
          ('my yoga class', 'yoga class'), ('the parents evening', 'parents evening'),
          ('my interview at Northwind', 'interview at Northwind'), ('the call with the architect', 'call with the architect'),
          ('the team lunch', 'team lunch'), ('my driving lesson', 'driving lesson'), ('the school play', 'school play'),
          ('the vet appointment', 'vet'), ('my haircut', 'haircut')]


def gen_event(r):
    title = r.choice(['dentist', 'team lunch', 'yoga class', 'parents evening', 'car service', 'coffee with Wren',
                      'piano lesson', 'flat viewing', 'physio', 'school run meeting', 'dinner at Rosa\'s', 'planning session'])
    when = r.choice(WHEN)
    k = r.randrange(5)
    a = {'title': title, 'when': when}
    if k == 0:
        m, said = r.choice([(30, 'half an hour'), (60, 'an hour'), (90, '90 minutes'), (45, '45 minutes'), (120, 'two hours')])
        a['minutes'] = m
        return cap(r.choice(['Add {t} {w} for {d}', 'Put {t} in the calendar {w}, it lasts {d}']).format(
            t=title, w=on(when), d=said)), a
    if k == 1:
        pl = r.choice(['the community hall', 'Room 4B', 'the Olive Tree', 'Castle Park', 'the Graz office'])
        a['place'] = pl
        return cap(r.choice(['Schedule {t} {w} at {p}', 'Add {t} at {p} {w} to my calendar']).format(t=title, w=on(when), p=pl)), a
    if k == 2:
        rep, said = r.choice([('weekly', 'every week'), ('monthly', 'every month'), ('daily', 'every day'), ('yearly', 'every year')])
        a['repeat'] = rep
        return cap('Put {t} in my calendar {w}, repeating {s}'.format(t=title, w=on(when), s=said)), a
    if k == 3:
        if r.random() < 0.5:
            m, said = r.choice([(15, '15 minutes'), (30, 'half an hour'), (60, 'an hour'), (1440, 'a day')])
            a['remind'] = m
            return cap('Add {t} {w} and remind me {s} before'.format(t=title, w=on(when), s=said)), a
        inv = r.choice(NAMES)
        a['invite'] = inv
        return cap('Set up {t} {w} and invite {i}'.format(t=title, w=on(when), i=inv)), a
    q = r.choice(['Put {t} in my calendar {w}', 'Add {t} {w} to my calendar', 'Schedule {t} {w}',
                  'Book {t} into my diary {w}', 'New calendar event: {t}, {w}', 'Pop {t} in the calendar {w}'])
    return cap(q.format(t=title, w=on(when))), a


FREE_LEN = [('an hour', 60), ('half an hour', 30), ('two hours', 120), ('45 minutes', 45), ('90 minutes', 90),
            ('20 minutes', 20), ('three hours', 180), ('an hour and a half', 90)]
FREE_FOR = ['a run', 'a haircut', 'lunch with {n}', 'a call with {n}', 'the gym', 'a walk', 'a quick catch-up', 'a dentist visit']


def gen_calendar(r):
    d = r.choice(['today', 'tomorrow', 'Friday', 'this week', 'next week', 'Monday', 'this afternoon', 'the weekend'])
    said = 'at ' + d if d == 'the weekend' else on(d)
    ev, ab = r.choice(EVENTS)
    t, a = pick(r, [
        ('What\'s on my calendar {d}?', {'when': d}), ('Do I have anything {d}?', {'when': d}),
        ('What meetings have I got {d}', {'when': d}),
        ('Show my schedule for {d0}', {'when': d}), ('Anything in the diary {d}?', {'when': d}),
        ('What have I got on {d}?', {'when': d}), ('Which appointments do I have {d}?', {'when': d}),
        ('When is {ev}?', {'about': ab}), ('What time is {ev} {d}?', {'about': ab, 'when': d}),
        ('Brief me for {ev}', {'about': ab, 'brief': True}), ('Get me ready for {ev} {d}', {'about': ab, 'when': d, 'brief': True}),
        ('What do I need to know before {ev}?', {'about': ab, 'brief': True}),
    ])
    return cap(t.format(d=said, d0=d, ev=ev)), {**a, 'want': 'events'}


def gen_calendar_free(r):
    """When I am free: the calendar's gaps, never a place's hours or a date sum."""
    d = r.choice(['today', 'tomorrow', 'Friday', 'Monday', 'Thursday', 'Saturday', 'next Tuesday', 'Wednesday'])
    ln, mins = r.choice(FREE_LEN)
    part = r.choice(['morning', 'afternoon', 'evening'])
    lo, lo24 = r.choice([('1pm', '13:00'), ('10', '10:00'), ('2:30', '14:30'), ('9am', '09:00'), ('noon', '12:00'), ('4pm', '16:00')])
    hi, hi24 = r.choice([('5pm', '17:00'), ('6', '18:00'), ('7:30pm', '19:30'), ('8pm', '20:00'), ('9 at night', '21:00')])
    f = r.choice(FREE_FOR).format(n=r.choice(NAMES))
    t, a = pick(r, [
        ('Am I free {d}?', {'when': d}), ('When am I free {d}?', {'when': d}), ('Have I got any free time {d}?', {'when': d}),
        ('Do I have a gap {d}?', {'when': d}), ('Is there an open slot in my day {d}?', {'when': d}),
        ('When do I have {ln} free {d}?', {'when': d, 'minutes': mins}),
        ('Find me {ln} {d} for {f}', {'when': d, 'minutes': mins}),
        ('Can I fit in {ln} for {f} {d}?', {'when': d, 'minutes': mins}),
        ('Is there a window of {ln} {d}?', {'when': d, 'minutes': mins}),
        ('Am I free {d0} {part}?', {'when': d, 'part': part}),
        ('Any free time {d0} {part} for {f}?', {'when': d, 'part': part}),
        ('Do I have {ln} spare {d0} {part}?', {'when': d, 'minutes': mins, 'part': part}),
        ('When am I free {d} after {lo}?', {'when': d, 'after': lo24}),
        ('Have I got a gap {d} before {hi}?', {'when': d, 'before': hi24}),
        ('Am I free {d} between {lo} and {hi}?', {'when': d, 'after': lo24, 'before': hi24}),
        ('Find me {ln} free {d} after {lo}', {'when': d, 'minutes': mins, 'after': lo24}),
        ('When could I squeeze in {f} {d}?', {'when': d}), ('What\'s my next free slot {d}?', {'when': d}),
        ('Do I have time for {f} {d}?', {'when': d}),
    ])
    if 'part' in a and d in ('today', 'tomorrow'):
        d0 = {'today': 'this', 'tomorrow': 'tomorrow'}[d]
    else:
        d0 = on(d) if d not in ('today', 'tomorrow') else d
    return cap(t.format(d=on(d), d0=d0, ln=ln, f=f, part=part, lo=lo, hi=hi)), {**a, 'want': 'free'}


def gen_delete_event(r):
    ev, ab = r.choice(EVENTS)
    d = r.choice(['tomorrow', 'Friday', 'next Monday', 'this afternoon', 'the 3rd', 'Saturday', 'next week'])
    t, a = pick(r, [
        ('Cancel {ev} {d}', {'event': ab, 'when': d}), ('Delete {ev} from my calendar', {'event': ab}),
        ('Take {ev} out of the diary', {'event': ab}), ('Remove {ev} {d} from the calendar', {'event': ab, 'when': d}),
        ('Clear my calendar {d}', {'when': d}), ('Remove everything in my calendar {d}', {'when': d}),
        ('Get rid of all my meetings {d}', {'when': d}), ('cancel {ev}', {'event': ab}),
    ])
    return cap(t.format(ev=ev, d=on(d))), a


def gen_move_event(r):
    ev, ab = r.choice(EVENTS)
    to = r.choice(['Thursday at 4', '3pm', 'next Tuesday', 'half past ten', 'tomorrow morning', 'the 12th at noon', 'Friday'])
    pl = r.choice(['the Olive Tree', 'Room 4B', 'the community hall', 'Hana\'s flat', 'the Kraków office', 'Zoom'])
    nt = r.choice(['catch-up with Femi', 'reading group', 'Q4 review', 'check-up', 'family dinner'])
    t, a = pick(r, [
        ('Move {ev} to {to}', {'event': ab, 'to': to}), ('Push {ev} back to {to}', {'event': ab, 'to': to}),
        ('Reschedule {ev} for {to}', {'event': ab, 'to': to}), ('Change {ev} to {to}', {'event': ab, 'to': to}),
        ('Rename {ev} to {nt}', {'event': ab, 'title': nt}), ('Call {ev} "{nt}" instead', {'event': ab, 'title': nt}),
        ('Change the location of {ev} to {pl}', {'event': ab, 'place': pl}),
        ('{ev} is now at {pl}, update it', {'event': ab, 'place': pl}),
        ('Move {ev} to {to} at {pl}', {'event': ab, 'to': to, 'place': pl}),
    ])
    return cap(t.format(ev=ev, to=to, pl=pl, nt=nt)), a


REPEATS = [('every day at 8', 'at 8', 'daily'), ('every weekday at 9am', 'at 9am', 'weekdays'),
           ('every Monday morning', 'Monday morning', 'weekly'), ('on the 1st of every month', 'the 1st', 'monthly'),
           ('every year on 4 May', '4 May', 'yearly'), ('each evening at 7', 'at 7', 'daily'),
           ('every Friday at 5', 'Friday at 5', 'weekly'), ('every weekday at 8:30', 'at 8:30', 'weekdays')]


def gen_reminder(r):
    what = r.choice(THINGS)
    k = r.randrange(4)
    if k == 0:
        said, when, rep = r.choice(REPEATS)
        return r.choice(['Remind me to {w} {s}', 'Set a reminder {s} to {w}']).format(w=what, s=said), \
            {'what': what, 'when': when, 'repeat': rep}
    if k == 1:
        return cap(r.choice(['Remind me to {w}', 'Add a reminder to {w}', 'I need a reminder to {w}']).format(w=what)), {'what': what}
    when = r.choice(WHEN)
    q = r.choice(['Remind me to {w} {t}', '{T}, remind me to {w}', 'Don\'t let me forget to {w} {t}',
                  'Set a reminder to {w} {t}', 'remind me {t} to {w}', 'Can you remind me to {w} {t}',
                  'Give me a nudge {t} to {w}', 'Ping me {t} to {w}'])
    return cap(q.format(w=what, t=on(when), T=cap(on(when)))), {'what': what, 'when': when}


TODOS = ['stamps', 'batteries', 'dog food', 'birthday card', 'printer ink', 'call the vet', 'return the library books',
         'new lightbulbs', 'oat milk', 'bin bags', 'fix the gate', 'wrapping paper']


def gen_todo(r):
    t1, t2 = r.sample(TODOS, 2)
    when = r.choice(['tomorrow', 'Friday at 5', 'next week', 'tonight at 7', 'Saturday morning'])
    t, a = pick(r, [
        ('What\'s on my to-do list?', {'do': 'show'}), ('Read me my to-dos', {'do': 'show'}),
        ('What reminders have I got on my list?', {'do': 'show'}), ('Show my to-do list', {'do': 'show'}),
        ('Add {a} to my to-do list', {'do': 'add', 'title': t1}), ('Put {a} on my list', {'do': 'add', 'title': t1}),
        ('Add {a} and {b} to my to-dos', {'do': 'add', 'title': f'{t1}, {t2}'}),
        ('Tick off {a}', {'do': 'done', 'title': t1}), ('Mark {a} as done', {'do': 'done', 'title': t1}),
        ('Cross {a} off my list', {'do': 'done', 'title': t1}), ('{a} is done, check it off', {'do': 'done', 'title': t1}),
        ('Take {a} off my list', {'do': 'delete', 'title': t1}), ('Delete {a} from my to-dos', {'do': 'delete', 'title': t1}),
        ('Move the {a} reminder to {w}', {'do': 'change', 'title': t1, 'when': when}),
    ])
    return cap(t.format(a=t1, b=t2, w=on(when))), a


ROUTINE_TIMES = ['every morning at 7', 'every day at 6pm', 'in 10 minutes', 'at 5pm', 'every Friday at 4',
                 'every weekday at 8:15', 'tonight at 9', 'in half an hour', 'every Sunday evening', 'at 7 tomorrow']
ROUTINE_DO = ['tell me the weather', 'read me the headlines', 'give me a summary of my day', 'tell me what\'s on my calendar',
              'tell me a joke', 'check the traffic to work', 'read me my unread messages',
              'tell me how many steps I\'ve done', 'give me a quote to start the day']
ROUTINE_EVENTS = [('whenever {n} messages me', 'read it out loud'), ('when I get home', 'tell me what\'s on tomorrow'),
                  ('when I arrive at work', 'tell me my meetings'), ('when a notification about my parcel arrives', 'tell me straight away'),
                  ('whenever {n} emails me', 'read me the subject'), ('when I leave the office', 'read me the traffic')]


def gen_routine(r):
    k = r.randrange(6)
    if k < 3:
        w, i = r.choice(ROUTINE_TIMES), r.choice(ROUTINE_DO)
        # "Tell me my steps in 10 minutes" reads as a span: a delay goes first.
        t = r.choice(['{W}, {i}', 'Set up a routine: {w}, {i}'] if w.startswith('in ') else
                     ['{W}, {i}', '{I} {w}', 'Set up a routine: {w}, {i}', 'I want you to {i} {w}', 'Please {i} {w}'])
        return t.format(w=w, i=i, W=cap(w), I=cap(i)), {'do': 'add', 'when': w, 'instruction': i}
    if k == 3:
        w, i = r.choice(ROUTINE_EVENTS)
        w = w.format(n=r.choice(NAMES))
        return r.choice(['{W}, {i}', 'From now on, {w}, {i}']).format(w=w, i=i, W=cap(w)), \
            {'do': 'add', 'when': w, 'instruction': i}
    if k == 4:
        return r.choice(['What routines have I set up?', 'Show my routines', 'List the things you do for me automatically',
                         'Which routines are running?', 'show me all my routines']), {'do': 'show'}
    x = r.choice(['morning weather', 'headlines', 'bedtime', 'parcel', 'step count', 'traffic'])
    return r.choice(['Delete the {x} routine', 'Remove my {x} routine', 'Get rid of the {x} routine',
                     'Stop the {x} routine for good']).format(x=x), {'do': 'delete', 'instruction': x}


# --- Alarms, timers, clocks ---

# Alarm times as said, and as the alarm tool asks for them: the hour as said, the minutes past it,
# and the half of the day only when the words give one. (said, hour, minute, ampm)
ALARM_TIMES = [('7am', 7, None, 'am'), ('6:30', 6, 30, None), ('half past six', 6, 30, None),
               ('quarter to eight', 7, 45, None), ('5:15 in the morning', 5, 15, 'am'), ('9 pm', 9, None, 'pm'),
               ('ten past seven', 7, 10, None), ('6', 6, None, None), ('7:20', 7, 20, None),
               ('quarter past five', 5, 15, None), ('8:45', 8, 45, None), ('6.30am', 6, 30, 'am'),
               ('ten to seven', 6, 50, None), ('11pm', 11, None, 'pm'), ('5 am', 5, None, 'am'), ('7:05', 7, 5, None),
               ('twenty past six', 6, 20, None), ('4:40 am', 4, 40, 'am'), ('quarter past nine', 9, 15, None),
               ('2pm', 2, None, 'pm'), ('8 o\'clock', 8, None, None), ('5:50', 5, 50, None), ('14:20', 14, 20, None),
               ('21:05', 21, 5, None), ('twenty to nine', 8, 40, None), ('five to six', 5, 55, None),
               ('25 past 10', 10, 25, None), ('half past four in the afternoon', 4, 30, 'pm'),
               ('8 in the evening', 8, None, 'pm'), ('quarter to seven tonight', 6, 45, 'pm'),
               ('ten to eleven at night', 10, 50, 'pm'), ('3:10 pm', 3, 10, 'pm'), ('06:15', 6, 15, None),
               ('23:40', 23, 40, None), ('quarter past six in the morning', 6, 15, 'am'), ('1:30 this afternoon', 1, 30, 'pm'),
               ('five past eight', 8, 5, None), ('twenty-five to seven', 6, 35, None), ('9:55', 9, 55, None)]
ALARM_SPANS = [('20 minutes', 20), ('an hour', 60), ('two hours', 120), ('45 minutes', 45), ('half an hour', 30),
               ('ninety minutes', 90), ('three hours', 180), ('an hour and a half', 90), ('10 minutes', 10),
               ('a quarter of an hour', 15), ('six hours', 360), ('35 minutes', 35)]


def alarm_time(r, wake=False):
    """A time as said and its arguments; a request to be woken means the morning unless it says otherwise."""
    said, h, m, half = r.choice(ALARM_TIMES)
    a = {'hour': h}
    if m is not None:
        a['minute'] = m
    if half:
        a['ampm'] = half
    elif wake and h <= 12:
        a['ampm'] = 'am'
    return said, a


def gen_alarm(r):
    k = r.randrange(6)
    if k == 0:
        said, a = alarm_time(r)
        lab = r.choice(['gym', 'meds', 'school run', 'flight', 'bins', 'pick up Wren', 'bread out of the oven', 'standup'])
        return r.choice(['Set an alarm for {t} called {l}', 'Alarm at {t} labelled {l}', 'Set a {t} alarm and name it {l}']
                        ).format(t=said, l=lab), {**a, 'label': lab}
    if k == 1:
        said, a = alarm_time(r)
        days = r.choice(['weekdays', 'every day', 'Mondays and Wednesdays', 'Saturdays', 'Tuesday and Thursday', 'weekends'])
        return r.choice(['Set an alarm for {t} on {d}', 'Alarm at {t}, repeat {d}', 'I want an alarm at {t} {d}']
                        ).format(t=said, d=days).replace('on every day', 'every day'), {**a, 'days': days}
    if k == 2:
        said, n = r.choice(ALARM_SPANS)
        return r.choice(['Set an alarm for {s} from now', 'Alarm in {s}', 'Wake me in {s}', 'Ring an alarm {s} from now',
                         'I\'m having a nap, alarm in {s}', 'Get me up in {s}']).format(s=said), {'in_minutes': n}
    if k == 3:
        said, a = alarm_time(r, wake=True)
        return r.choice(['Wake me up at {t}', 'Get me up at {t} tomorrow', 'Wake me {t} tomorrow', 'Could you wake me at {t}',
                         'I need waking at {t}', 'Wake me at {t}, I\'ve got an early start']).format(t=said), a
    said, a = alarm_time(r)
    t = r.choice(['Set an alarm for {t}', 'Alarm at {t} please', 'set alarm {t}', 'Set my alarm for {t} please', 'alarm for {t}',
                  'Put an alarm on for {t}', 'I need an alarm at {t}', 'New alarm: {t}'])
    return t.format(t=said), a


def gen_alarm_other(r):
    said, at = alarm_time(r)
    t, a = pick(r, [
        ('Turn off my alarm', {'do': 'cancel'}), ('Cancel the alarm for {t}', {'do': 'cancel', **at}),
        ('Switch off all my alarms', {'do': 'cancel'}), ('Delete the alarm', {'do': 'cancel'}),
        ('Get rid of tomorrow\'s alarm', {'do': 'cancel'}), ('Turn off the alarm I set for {t}', {'do': 'cancel', **at}),
        ('Snooze', {'do': 'snooze'}), ('Snooze the alarm', {'do': 'snooze'}), ('Five more minutes, snooze it', {'do': 'snooze'}),
        ('hit snooze', {'do': 'snooze'}),
        ('When is my next alarm?', {'do': 'next'}), ('What time is my alarm set for tomorrow?', {'do': 'next'}),
        ('Have I got an alarm set?', {'do': 'next'}), ('When will my alarm go off?', {'do': 'next'}),
        ('Show me my alarms', {'do': 'show'}), ('Open my alarms', {'do': 'show'}), ('List all my alarms', {'do': 'show'}),
        ('Move my alarm to {t}', {'do': 'set', **at}), ('Change the alarm to {t} instead', {'do': 'set', **at}),
        ('Make my alarm {t}, not what it is now', {'do': 'set', **at}),
    ])
    return t.format(t=said), a


DURATIONS = [('90 seconds', 1.5), ('30 seconds', 0.5), ('45 seconds', 0.75), ('a minute and a half', 1.5), ('an hour', 60),
             ('two hours', 120), ('an hour and a half', 90), ('a quarter of an hour', 15), ('half an hour', 30),
             ('20 minutes', 20), ('3 minutes', 3), ('8 minutes', 8), ('one minute', 1), ('6 seconds', 0.1)]


def gen_timer(r):
    lab = r.choice(['pasta', 'eggs', 'laundry', 'parking', 'tea', 'oven', 'pizza', 'rice', 'plank', 'bread'])
    k = r.randrange(4)
    if k == 0:
        said, m = r.choice(DURATIONS)
        return cap(r.choice(['Pop a countdown on for {d}', 'Run a countdown of {d}', 'I need a countdown, {d}',
                             'Count me down {d}', 'Start counting down {d} from now', 'Countdown please, {d} long']).format(d=said)), \
            {'minutes': m}
    if k == 1:
        said, m = r.choice(DURATIONS)
        return r.choice(['Time the {l} for me, {d}', 'The {l} needs {d}, start a timer called {l}', 'Countdown for the {l}: {d}',
                         'Start a {l} countdown of {d}']).format(d=said, l=lab), {'minutes': m, 'label': lab}
    if k == 2:
        t, a = pick(r, [('Stop the countdown', {'do': 'cancel'}), ('Scrap the {l} countdown', {'do': 'cancel', 'label': lab}),
                        ('Get rid of every timer that\'s running', {'do': 'cancel'}), ('I don\'t need the timer any more, cancel it', {'do': 'cancel'}),
                        ('The {l} is done early, kill its timer', {'do': 'cancel', 'label': lab}),
                        ('Clear all the countdowns', {'do': 'cancel'})])
        return t.format(l=lab), a
    n = r.choice([2, 3, 4, 5, 7, 10, 12, 15, 18, 20, 25, 40, 45])
    q = r.choice(['Put {n} minutes on the clock', 'Countdown of {n} minutes please', 'I need {n} minutes timed',
                  'Time {n} minutes for me', 'Set me a {n} min countdown', 'Can I have a {n} minute countdown'])
    return q.format(n=n), {'minutes': n}


def gen_time_in(r):
    p = r.choice(TOWNS + COUNTRIES)
    k = r.randrange(4)
    if k == 0:
        return r.choice(['My watch stopped, what\'s the time now?', 'Tell me the time please', 'Clock check, what time is it here?',
                         'What time do you make it?', 'Exactly what time is it right now?']), {}
    if k == 1:
        p1, p2 = r.sample(TOWNS, 2)
        t = r.choice(['3pm', '9am', '6:30 in the evening', 'noon', '10pm', '8:15am'])
        q, at = r.choice([('The call is at {t} {a} time. What\'s that in {b}?', '{t} {a} time'),
                          ('When it\'s {t} in {a}, what time is it in {b}?', '{t} in {a}'),
                          ('If it\'s {t} here, what does the clock say in {b}?', '{t} here'),
                          ('Turn {t} {a} time into {b} time', '{t} {a} time')])
        return q.format(t=t, a=p1, b=p2), {'place': p2, 'at': at.format(t=t, a=p1)}
    return r.choice(['My cousin is in {p}, what\'s the clock saying there now?', 'Is it a sensible hour to ring {p} right now?',
                     'Local time over in {p}?', 'What hour is it in {p} at the moment?', 'Is it morning yet in {p}?',
                     'Would they be asleep in {p}? What time is it there?', 'Current local time, {p}?',
                     'Have they finished work in {p} yet, what time is it there?']).format(p=p), {'place': p}


def gen_date(r):
    y = r.choice([2025, 2026, 2027, 2028, 2030, 2031])
    m = r.randrange(12)
    d = r.randint(1, 28)
    said = r.choice([f'{d} {MONTHS[m]} {y}', f'{MONTHS[m]} {d}, {y}', f'{d} {MONTHS[m]}', f'{MONTHS[m]} {d}'])
    k = r.randrange(7)
    if k == 0:
        return r.choice(['I\'ve lost track, what\'s the date?', 'Which day of the month is it today?', 'Tell me today\'s full date',
                         'What date are we on today?', 'Is it the 17th or the 18th today?', 'For this form, what is today\'s date?']), \
            {'ask': 'today'}
    if k == 1:
        return r.choice(['Which day of the week will {s} be?', '{s}, what weekday is that?', 'Does {s} land on a weekend?',
                         'Is {s} a Monday?', 'Tell me the weekday for {s}', 'Is {s} even a real date?']).format(s=said), \
            {'ask': 'weekday', 'date': said}
    if k == 2:
        return r.choice(['Count the days from now to {s}', 'How many sleeps until {s}?', 'Days remaining before {s}?',
                         'How far off is {s}, in days?', 'Number of days between today and {s}?']).format(s=said), \
            {'ask': 'days_until', 'date': said}
    if k == 3:
        past = f'{d} {MONTHS[m]} {r.choice([2019, 2021, 2023, 2024, 2025])}'
        return r.choice(['How many days have passed since {s}?', 'Count the days since {s}', 'It\'s been how many days since {s}?',
                         'Days gone by since {s}?']).format(s=past), {'ask': 'days_since', 'date': past}
    if k == 4:
        yy = r.choice([2028, 2030, 2032, 2100, 1900, 2024, 2034, 2044])
        return r.choice(['Does February have a 29th in {y}?', 'Will there be a 29 February in {y}?', 'Is {y} one of those leap years?',
                         'Leap year check: {y}']).format(y=yy), {'ask': 'leap_year', 'year': yy}
    if k == 5:
        if r.random() < 0.5:
            return r.choice(['Has {M} {y} got 30 or 31 days?', 'How long is {M} {y} in days?', 'Number of days in {M} {y}?']
                            ).format(M=MONTHS[m], y=y), {'ask': 'days_in_month', 'month': m + 1, 'year': y}
        return r.choice(['Is {M} a 30 or 31 day month?', 'How many days has {M} got?']).format(M=MONTHS[m]), \
            {'ask': 'days_in_month', 'month': m + 1}
    n = r.choice([10, 14, 28, 30, 45, 60, 90, 100, 180])
    t, a = pick(r, [('Add {n} days to {s}, what date is that?', {'ask': 'add_days', 'date': said, 'days': n}),
                    ('Which date is {n} days from now?', {'ask': 'add_days', 'days': n}),
                    ('Go back {n} days from {s}, what date do I land on?', {'ask': 'add_days', 'date': said, 'days': -n}),
                    ('My notice period is {w} weeks from {s}, when does it end?', {'ask': 'add_days', 'date': said, 'days': 7 * (n % 8 + 1)}),
                    ('The lease runs {mo} months from {s}. End date?', {'ask': 'add_days', 'date': said, 'months': n % 11 + 1}),
                    ('Which date will it be {mo} months from now?', {'ask': 'add_days', 'months': n % 11 + 1})])
    return t.format(n=n, s=said, w=n % 8 + 1, mo=n % 11 + 1), a


def gen_holidays(r):
    h = r.choice(['Easter Monday', 'Good Friday', 'Boxing Day', 'Whit Monday', 'Labour Day', 'Thanksgiving', 'Midsummer',
                  'Ascension Day', 'May Day', 'St Patrick\'s Day'])
    c = r.choice(['Ireland', 'Germany', 'Japan', 'Canada', 'Spain', 'Scotland', 'Norway', 'Poland', 'Australia', 'New Zealand',
                  'France', 'the US'])
    y = r.choice([2027, 2028, 2029])
    t, a = pick(r, [
        ('Which date does {h} fall on in {y}?', {'name': h, 'year': y}), ('{h} {y}, what\'s the date?', {'name': h, 'year': y}),
        ('What date is {h} this year?', {'name': h}), ('Is there a bank holiday coming up soon?', {}),
        ('Next day off for everyone in {c}, when is it?', {'country': c}),
        ('Do people in {c} get {h} off work?', {'country': c, 'name': h}),
        ('Give me the {y} bank holiday dates for {c}', {'country': c, 'year': y}),
        ('Which public holidays does {c} have?', {'country': c}), ('When\'s the next long weekend from a bank holiday?', {}),
    ])
    return t.format(h=h, c=c, y=y), a


def gen_sun_moon(r):
    p, wd = r.choice(TOWNS), r.choice(WEEKDAYS)
    t, a = pick(r, [
        ('When is sunset in {p}?', {'what': 'sun', 'place': p}), ('What time does the sun rise in {p} tomorrow?',
                                                                  {'what': 'sun', 'place': p, 'day': 'tomorrow'}),
        ('Sunrise tomorrow?', {'what': 'sun', 'day': 'tomorrow'}), ('When does it get dark today?', {'what': 'sun'}),
        ('What time\'s sunset on {wd}?', {'what': 'sun', 'day': wd}), ('How long is the day in {p}?', {'what': 'sun', 'place': p}),
        ('How many hours of daylight are there in {p}?', {'what': 'sun', 'place': p}),
        ('What phase is the moon in?', {'what': 'moon'}), ('Is it a full moon tonight?', {'what': 'moon'}),
        ('When\'s the next full moon?', {'what': 'moon'}), ('What will the moon look like on {wd}?', {'what': 'moon', 'day': wd}),
        ('Is the moon waxing or waning?', {'what': 'moon'}),
    ])
    return t.format(p=p, wd=wd), a


# --- Places and travel ---

MODES = {'walking': ['walking', 'on foot'], 'driving': ['driving', 'by car'], 'transit': ['by bus', 'on public transport', 'by tram'],
         'cycling': ['by bike', 'cycling']}


def gen_navigate(r):
    if r.random() < 0.2:
        n = r.choice([x for x in NAMES if x not in ('Mum', 'Dad', 'Grandma')])
        d = r.choice(['{n}\'s house', '{n}\'s place', '{n}\'s flat']).format(n=n)
        return r.choice(['Take me to {d}', 'Directions to {d}', 'Navigate to {d}', 'Get me to {d}']).format(d=d), \
            {'destination': d, 'home_of': n}
    mode = r.choice([None, None, 'walking', 'driving', 'transit', 'cycling'])
    # Walking or cycling to another town reads oddly: those go to places in town.
    d = r.choice(PLACES if mode in ('walking', 'cycling', 'transit') else PLACES + TOWNS)
    a = {'destination': d}
    if mode:
        a['mode'] = mode
        q = r.choice(['Directions to {d} {m}', 'Get me to {d} {m}', 'Show me the way to {d} {m}', 'Navigate to {d} {m}',
                      'take me to {d} {m}']).format(d=d, m=r.choice(MODES[mode]))
    else:
        q = r.choice(['Take me to {d}', 'Navigate to {d}', 'Start directions to {d}', 'Guide me to {d}',
                      'Start navigation to {d}', 'Lead the way to {d}', 'Get me to {d} please']).format(d=d)
    return q, a


def gen_navigate_home(r):
    mode = r.choice([None, 'walking', 'driving', 'transit', 'cycling'])
    if not mode:
        return r.choice(['Take me home', 'Navigate home', 'Directions home please', 'Get me home', 'Start directions home']), \
            {'destination': 'home'}
    return r.choice(['Get me home {w}', 'Navigate home {w}', 'Directions home {w}']).format(w=r.choice(MODES[mode])), \
        {'destination': 'home', 'mode': mode}


def gen_trip(r):
    a_, b = r.sample(TOWNS, 2)
    far = r.choice(TOWNS + COUNTRIES)
    when = r.choice(['tomorrow', 'Friday', '12 March', 'next Monday', 'today', 'the 20th'])
    t, a = pick(r, [
        ('Find flights to {far} {w}', {'to': far, 'by': 'flight', 'when': when}),
        ('Flights from {a} to {b} {w}', {'to': b, 'from': a_, 'by': 'flight', 'when': when}),
        ('Look up flights to {far}', {'to': far, 'by': 'flight'}),
        ('Train times from {a} to {b}', {'to': b, 'from': a_, 'by': 'train'}),
        ('Get me trains to {b}', {'to': b, 'by': 'train'}), ('Is there a coach from {a} to {b}?', {'to': b, 'from': a_, 'by': 'coach'}),
        ('Plan a trip to {far}', {'to': far, 'by': 'quickest'}), ('What\'s the best way to get to {far}?', {'to': far, 'by': 'quickest'}),
        ('How do I get from {a} to {b}? Plan the journey', {'to': b, 'from': a_, 'by': 'quickest'}),
        ('Driving route from {a} to {b}', {'to': b, 'from': a_, 'by': 'drive'}),
        ('Show me every way to get to {b}', {'to': b, 'by': 'any'}),
        ('Coach tickets to {b}', {'to': b, 'by': 'coach'}),
    ])
    return t.format(far=far, a=a_, b=b, w=on(when)), a


CUISINES = ['Thai', 'Italian', 'Lebanese', 'vegan', 'sushi', 'Mexican', 'Ethiopian', 'Georgian', 'tapas', 'Korean']
TRADES = ['plumber', 'electrician', 'locksmith', 'dentist', 'mechanic', 'dog groomer', 'roofer', 'window cleaner', 'tailor']


def gen_links(r):
    p, c, tr = r.choice(TOWNS), r.choice(CUISINES), r.choice(TRADES)
    w = r.choice(['tonight', 'tomorrow', 'Saturday', 'this Friday', 'Sunday'])
    item = r.choice(['a phone case', 'running shoes', 'a desk lamp', 'a kettle', 'a tent', 'noise-cancelling headphones'])
    show = r.choice(['the Lantern Club gig', 'the panto', 'the Galway United match', 'the jazz festival', 'Hamlet'])
    dish = r.choice(['banana bread', 'a lentil curry', 'shakshuka', 'apple crumble', 'a Sunday roast', 'pad thai'])
    film = r.choice(['the new Pixar film', 'The Glass Orchard', 'Midnight at Bergen', 'the latest Bond film'])
    t, a = pick(r, [
        ('Book a table for {c} food in {p}', {'kind': 'restaurant', 'query': f'{c} food', 'near': p}),
        ('Find a {c} restaurant near me', {'kind': 'restaurant', 'query': c}),
        ('Table for four at a {c} place in {p} {w}', {'kind': 'restaurant', 'query': c, 'near': p, 'when': w}),
        ('Find me a hotel in {p} for {w}', {'kind': 'hotel', 'near': p, 'when': w}),
        ('I need somewhere to stay in {p}', {'kind': 'hotel', 'near': p}),
        ('Tickets for {show} in {p}', {'kind': 'event', 'query': show, 'near': p}),
        ('Get me tickets to {show} {w}', {'kind': 'event', 'query': show, 'when': w}),
        ('Where can I buy {item}?', {'kind': 'shopping', 'query': item}), ('Compare prices for {item}', {'kind': 'shopping', 'query': item}),
        ('Find a {tr} in {p}', {'kind': 'service', 'query': tr, 'near': p}), ('I need a {tr} near me', {'kind': 'service', 'query': tr}),
        ('Order a {c} takeaway', {'kind': 'takeaway', 'query': c}), ('Get a {c} takeaway in {p}', {'kind': 'takeaway', 'query': c, 'near': p}),
        ('Where can I park in {p}?', {'kind': 'parking', 'near': p}), ('Find parking near me', {'kind': 'parking'}),
        ('Find an EV charger near me', {'kind': 'charging'}), ('Where can I charge my car in {p}?', {'kind': 'charging', 'near': p}),
        ('Find me a recipe for {dish}', {'kind': 'recipe', 'query': dish}), ('Recipe links for {dish}', {'kind': 'recipe', 'query': dish}),
        ('What\'s on at the cinema in {p}?', {'kind': 'film', 'near': p}), ('Tickets for {film} {w}', {'kind': 'film', 'query': film, 'when': w}),
    ])
    return t.format(p=p, c=c, tr=tr, w=w, item=item, show=show, dish=dish, film=film), a


def gen_ride(r):
    d = r.choice(PLACES + ['the Grand Hotel', '22 Elm Road', 'Platform Bar', 'the stadium'])
    t, a = pick(r, [
        ('Order an Uber for me, going to {d}', {'destination': d, 'app': 'uber'}), ('I need a taxi, heading to {d}', {'destination': d}),
        ('Order a cab home', {'destination': 'home'}), ('Call me a Bolt', {'app': 'bolt'}),
        ('Sort me a Lyft over to {d}', {'destination': d, 'app': 'lyft'}),
        ('Use Free Now to get me a taxi to {d}', {'destination': d, 'app': 'freenow'}),
        ('Can you get me a taxi?', {}), ('Book a ride on Uber, destination {d}', {'destination': d, 'app': 'uber'}),
        ('Grab me a cab, I\'m going to {d}', {'destination': d}), ('A Bolt to {d} please', {'destination': d, 'app': 'bolt'}),
        ('Order me a taxi from here', {}),
    ])
    return t.format(d=d), a


def gen_app_search(r):
    n = r.choice([x for x in NAMES if x not in ('Mum', 'Dad', 'Grandma')])
    yt = r.choice(['how to fix a dripping tap', 'sourdough starter tutorial', 'beginner yoga', 'cat videos',
                   'how to tie a bowline knot', 'guitar lessons for beginners'])
    item = r.choice(['a phone case', 'running shoes', 'a desk lamp', 'AA batteries', 'a yoga mat', 'a bike pump'])
    appq = r.choice(['a bird song app', 'a step counter', 'offline maps', 'a budgeting app', 'a podcast player'])
    poi = r.choice(['cafés', 'petrol stations', 'parks', 'cash machines', 'bike shops', 'vegan restaurants', 'pharmacies'])
    art = r.choice(['Velvet Harbour', 'The Lantern Club', 'Mira Solberg', 'Northern Static'])
    g = r.choice(['how long to boil an egg', 'symptoms of hay fever', 'the Harbour Pool timetable', 'cheap flights to Cork',
                  'how to descale a kettle'])
    t, a = pick(r, [
        ('Search YouTube for {yt}', {'app': 'youtube', 'query': yt}), ('Look up {yt} on YouTube', {'app': 'youtube', 'query': yt}),
        ('Search Amazon for {item}', {'app': 'amazon', 'query': item}), ('Find {item} on Amazon', {'app': 'amazon', 'query': item}),
        ('Search the Play Store for {appq}', {'app': 'playstore', 'query': appq}),
        ('Show me {poi} on the map', {'app': 'maps', 'query': poi}), ('Find {poi} near me on Maps', {'app': 'maps', 'query': poi}),
        ('Google {g}', {'app': 'google', 'query': g}), ('Search Google for {g}', {'app': 'google', 'query': g}),
        ('Search the web for {g}', {'app': 'web', 'query': g}), ('Search Spotify for {art}', {'app': 'spotify', 'query': art}),
        ('Look up {poi} on Waze', {'app': 'waze', 'query': poi}),
        ('Show {n}\'s house on the map', {'app': 'maps', 'query': f'{n}\'s house', 'home_of': n}),
    ])
    return t.format(yt=yt, item=item, appq=appq, poi=poi, art=art, g=g, n=n), a


def gen_location(r):
    pl = r.choice(['the gym', 'the library', 'Grandma\'s', 'the garden centre', 'the Lyon office', 'the dentist', 'the allotment',
                   'the pool', 'work'])
    w = r.choice(['yesterday afternoon', 'on Saturday night', 'at 3pm yesterday', 'last Tuesday', 'this morning'])
    w2 = r.choice(['today', 'yesterday', 'this week', 'last week'])
    t, a = pick(r, [
        ('What\'s the nearest town?', {'question': 'nearest_places'}), ('Which city am I closest to?', {'question': 'nearest_places'}),
        ('What\'s near here?', {'question': 'nearest_places'}), ('Anything interesting nearby?', {'question': 'nearest_places'}),
        ('What is the closest village to me?', {'question': 'nearest_places'}),
        ('Where am I?', {'question': 'where_now'}), ('What street am I on?', {'question': 'where_now'}),
        ('Which part of town is this?', {'question': 'where_now'}), ('Tell me my current location', {'question': 'where_now'}),
        ('Where was I {w}?', {'question': 'where_was', 'when': w}),
        ('Where did I park?', {'question': 'parked'}), ('Where did I leave the car?', {'question': 'parked'}),
        ('Remind me where I parked', {'question': 'parked'}),
        ('When was I last at {pl}?', {'question': 'last_visit', 'place': pl}),
        ('When did I last go to {pl}?', {'question': 'last_visit', 'place': pl}),
        ('How long was I at {pl} {w2}?', {'question': 'time_at', 'place': pl, 'when': w2}),
        ('How much time did I spend at {pl} {w2}?', {'question': 'time_at', 'place': pl, 'when': w2}),
        ('Where did I go {w2}?', {'question': 'visited', 'when': w2}),
        ('Which places did I visit {w2}?', {'question': 'visited', 'when': w2}),
        ('Have I been to {pl} {w2}?', {'question': 'visited', 'place': pl, 'when': w2}),
    ])
    return t.format(w=w, w2=w2, pl=pl), a


def gen_name_place(r):
    x = r.choice(['Nan\'s', 'the allotment', 'Work', 'Riverside Gym', 'secret beach', 'Kofi\'s flat', 'the good bakery',
                  'Football pitch', 'Mum\'s new house', 'the quiet bench'])
    return r.choice(['Call this place {x}', 'Name this spot {x}', 'Save where I am as {x}', 'This place is {x}',
                     'Label this location {x}', 'Tag this place as {x}', 'Name the place I\'m at {x}',
                     'From now on this spot is called {x}']).format(x=x), {'name': x}


def gen_weather(r):
    p = r.choice([None] + TOWNS)
    d = r.choice(['today', 'tomorrow', 'Saturday', 'this weekend', 'tonight', 'Monday', None])
    pd = ('in ' + p if p else '') + (' ' + on(d) if d else '')
    t = r.choice(['What\'s the weather {x}?', 'Weather {x}', 'Will it rain {x}?', 'Is it going to be sunny {x}?',
                  'How warm will it be {x}?', 'Forecast {x}', 'Should I take an umbrella {x}?', 'Is it going to snow {x}?',
                  'what\'s it going to be like {x}', 'Do I need a coat {x}?'])
    a = {}
    if p:
        a['place'] = p
    if d:
        a['day'] = d
    return re.sub(r'\s+', ' ', t.format(x=pd.strip())).replace(' ?', '?').strip(), a


def gen_alerts(r):
    p = r.choice(TOWNS)
    t, a = pick(r, [
        ('Are there any weather warnings for {p}?', {'what': 'weather', 'place': p}), ('Any storm warnings here?', {'what': 'weather'}),
        ('Is there a flood warning in {p}?', {'what': 'weather', 'place': p}), ('Severe weather alerts near me?', {'what': 'weather'}),
        ('Is there a heat warning in {p} today?', {'what': 'weather', 'place': p}), ('Any amber warnings out?', {'what': 'weather'}),
        ('Were there any earthquakes today?', {'what': 'earthquakes'}), ('Any recent earthquakes near {p}?', {'what': 'earthquakes', 'place': p}),
        ('Was that an earthquake just now?', {'what': 'earthquakes'}), ('Earthquakes in the last day?', {'what': 'earthquakes'}),
    ])
    return t.format(p=p), a


# --- Media and apps ---

def gen_play(r):
    s = r.choice(SONGS)
    if r.random() < 0.3:
        app = r.choice(['Spotify', 'YouTube', 'YouTube Music', 'Deezer', 'Apple Music'])
        return r.choice(['Play {s} on {a}', 'Put {s} on {a}', 'Open {a} and play {s}']).format(s=s, a=app), {'query': s, 'app': app}
    return cap(r.choice(['Play {s}', 'Put on {s}', 'I want to listen to {s}', 'Can you play {s}', 'Start playing {s}',
                         'play {s} please', 'Stick on {s}', 'Let\'s have {s}']).format(s=s)), {'query': s}


def gen_media(r):
    n = r.choice([10, 15, 20, 30, 45, 90])
    t, a = pick(r, [
        ('Pause the music', {'command': 'pause'}), ('Pause this', {'command': 'pause'}), ('Hold the podcast', {'command': 'pause'}),
        ('Pause the video', {'command': 'pause'}), ('Resume', {'command': 'play'}), ('Carry on playing', {'command': 'play'}),
        ('Unpause', {'command': 'play'}), ('Keep playing the podcast', {'command': 'play'}),
        ('Next song', {'command': 'skip'}), ('Skip this track', {'command': 'skip'}), ('Next track please', {'command': 'skip'}),
        ('Skip to the next episode', {'command': 'skip'}), ('Previous song', {'command': 'previous'}),
        ('Go back a track', {'command': 'previous'}), ('Play the last song again', {'command': 'previous'}),
        ('Stop the music', {'command': 'stop'}), ('Stop playing', {'command': 'stop'}), ('Turn the music off', {'command': 'stop'}),
        ('Skip ahead {n} seconds', {'command': 'forward', 'seconds': n}), ('Fast forward {n} seconds', {'command': 'forward', 'seconds': n}),
        ('Go back {n} seconds', {'command': 'back', 'seconds': n}), ('Rewind {n} seconds', {'command': 'back', 'seconds': n}),
        ('Jump back a minute', {'command': 'back', 'seconds': 60}), ('Forward two minutes', {'command': 'forward', 'seconds': 120}),
        ('What song is this?', {'command': 'what'}), ('What\'s playing?', {'command': 'what'}), ('Who sings this?', {'command': 'what'}),
        ('What\'s this track called?', {'command': 'what'}),
    ])
    return t.format(n=n), a


def gen_open_app(r):
    a = r.choice(APPS)
    return r.choice(['Open {a}', 'Launch {a}', 'Bring up {a}', 'Start {a}', 'Fire up {a}', 'Switch to {a}', 'open {a} please',
                     'Get {a} up for me']).format(a=a), {'name': a.replace('the ', '')}


def gen_run_automation(r):
    x = r.choice(['Leaving Work', 'Bedtime', 'Morning Coffee', 'Log Water', 'Gym Mode', 'Car Connected', 'Night Lights',
                  'Send ETA', 'Focus Hour', 'Feed the Fish', 'Holiday Mode'])
    if r.random() < 0.25:
        x, inp = r.choice([('Log Water', '500 ml'), ('Log Weight', '72.4 kg'), ('Add Expense', '12.50 lunch'),
                           ('Journal', 'good day, long walk'), ('Send ETA', 'Sam')])
        return r.choice(['Run {x} with {i}', 'Run my {x} shortcut with "{i}"', 'Start the {x} task and give it {i}']
                        ).format(x=x, i=inp), {'name': x, 'input': inp}
    return r.choice(['Run my {x} shortcut', 'Run the {x} shortcut', 'Start the Tasker task {x}', 'Trigger {x} in Tasker',
                     'Run my {x} automation', 'Kick off the {x} shortcut', 'Fire the {x} task']).format(x=x), {'name': x}


# --- Phone, health, home ---

def gen_phone_setting(r):
    lv, sec = r.choice([10, 25, 30, 40, 50, 60, 75, 80, 100]), r.choice([(15, '15 seconds'), (30, '30 seconds'), (60, 'a minute'),
                                                                        (120, '2 minutes'), (300, '5 minutes')])
    t, a = pick(r, [
        ('Turn on the torch', {'setting': 'torch', 'on': True}), ('Flashlight off', {'setting': 'torch', 'on': False}),
        ('Torch on please', {'setting': 'torch', 'on': True}), ('Switch the flashlight on', {'setting': 'torch', 'on': True}),
        ('Volume up', {'setting': 'volume', 'change': 'up'}), ('Turn it down a bit', {'setting': 'volume', 'change': 'down'}),
        ('Mute the phone', {'setting': 'volume', 'change': 'mute'}), ('Unmute my phone', {'setting': 'volume', 'change': 'unmute'}),
        ('Set the volume to {lv} percent', {'setting': 'volume', 'level': lv}), ('Max volume', {'setting': 'volume', 'change': 'max'}),
        ('Turn the media volume up', {'setting': 'volume', 'change': 'up', 'stream': 'media'}),
        ('Turn the alarm volume all the way up', {'setting': 'volume', 'change': 'max', 'stream': 'alarm'}),
        ('Lower the ringtone volume', {'setting': 'volume', 'change': 'down', 'stream': 'ring'}),
        ('Put the phone on vibrate', {'setting': 'ringer', 'change': 'vibrate'}),
        ('Put my phone on silent', {'setting': 'ringer', 'change': 'silent'}),
        ('Take the phone off silent', {'setting': 'ringer', 'change': 'ring'}),
        ('Turn on do not disturb', {'setting': 'dnd', 'on': True}), ('Switch off do not disturb', {'setting': 'dnd', 'on': False}),
        ('Set brightness to {lv} percent', {'setting': 'brightness', 'level': lv}),
        ('Make the screen brighter', {'setting': 'brightness', 'change': 'up'}),
        ('Dim the screen', {'setting': 'brightness', 'change': 'down'}),
        ('Put brightness on auto', {'setting': 'brightness', 'change': 'auto'}),
        ('Turn off auto-rotate', {'setting': 'auto_rotate', 'on': False}), ('Lock the screen rotation', {'setting': 'auto_rotate', 'on': False}),
        ('Set the screen timeout to {s}', {'setting': 'screen_timeout', 'seconds': sec[0]}),
        ('Switch Wi-Fi off', {'setting': 'wifi', 'on': False}), ('Turn the wifi on', {'setting': 'wifi', 'on': True}),
        ('Bluetooth on', {'setting': 'bluetooth', 'on': True}), ('Turn off Bluetooth', {'setting': 'bluetooth', 'on': False}),
        ('Open airplane mode settings', {'setting': 'airplane'}), ('Turn on my hotspot', {'setting': 'hotspot', 'on': True}),
        ('Open the hotspot settings', {'setting': 'hotspot'}), ('Turn on battery saver', {'setting': 'battery_saver', 'on': True}),
        ('Switch off location', {'setting': 'location', 'on': False}), ('Switch to dark mode', {'setting': 'dark_mode', 'on': True}),
        ('Turn on night light', {'setting': 'night_light', 'on': True}), ('Open the text size settings', {'setting': 'text_size'}),
        ('Open display settings', {'setting': 'display'}), ('Take me to the sound settings', {'setting': 'sound'}),
        ('Open storage settings', {'setting': 'storage'}), ('Turn NFC off', {'setting': 'nfc', 'on': False}),
        ('Open the wallpaper settings', {'setting': 'wallpaper'}), ('Open accessibility settings', {'setting': 'accessibility'}),
        ('Go to the Bluetooth settings', {'setting': 'bluetooth'}), ('Open notification settings', {'setting': 'notifications'}),
        ('Open the VPN settings', {'setting': 'vpn'}), ('Open date and time settings', {'setting': 'date_time'}),
        ('Open the keyboard settings', {'setting': 'keyboard'}), ('Open developer options', {'setting': 'developer'}),
        ('Check for a system update', {'setting': 'system_update'}), ('Open the data usage page', {'setting': 'data_usage'}),
        ('Open the colour settings for my screen', {'setting': 'display'}),
    ])
    return t.format(lv=lv, s=sec[1]), a


def gen_phone_info_q(r):
    w, x = r.choice([('battery', 'battery'), ('storage', 'storage'), ('memory', 'RAM'), ('device', 'Android version'),
                     ('connections', 'Wi-Fi'), ('connections', 'Bluetooth'), ('connections', 'mobile data'), ('sound', 'ringer'),
                     ('display', 'brightness'), ('battery_health', 'battery health')])
    return r.choice(['Check my {x}', 'What\'s my {x} like?', 'Tell me my {x} status', 'How\'s my {x} looking?',
                     'Quick check on the phone\'s {x}']).format(x=x), {'what': w}


def gen_phone_info(r):
    app = r.choice(['Instagram', 'TikTok', 'YouTube', 'WhatsApp', 'Chrome', 'Duolingo'])
    dsaid, dv = r.choice([('today', 'today'), ('yesterday', 'yesterday'), ('this week', 'week')])
    t, a = pick(r, [
        ('How much battery have I got?', {'what': 'battery'}), ('Is my phone charging?', {'what': 'battery'}),
        ('What\'s my battery at?', {'what': 'battery'}), ('How much space is left on my phone?', {'what': 'storage'}),
        ('Is my storage nearly full?', {'what': 'storage'}), ('How much RAM is free?', {'what': 'memory'}),
        ('Is Bluetooth on?', {'what': 'connections'}), ('Am I on Wi-Fi?', {'what': 'connections'}),
        ('Is airplane mode on?', {'what': 'connections'}), ('Which network am I on?', {'what': 'connections'}),
        ('What\'s my volume at?', {'what': 'sound'}), ('Is my phone on silent?', {'what': 'sound'}),
        ('Is dark mode on?', {'what': 'display'}), ('How bright is my screen?', {'what': 'display'}),
        ('What Android version am I on?', {'what': 'device'}), ('What phone model is this?', {'what': 'device'}),
        ('When was the last security patch?', {'what': 'device'}), ('Is {app} installed?', {'what': 'apps', 'app': app}),
        ('What apps have I got?', {'what': 'apps'}), ('How healthy is my battery?', {'what': 'battery_health'}),
        ('How long have I spent on {app} {d}?', {'what': 'screen_time', 'app': app, 'day': dv}),
        ('What was my screen time {d}?', {'what': 'screen_time', 'day': dv}), ('What have I copied?', {'what': 'clipboard'}),
        ('What\'s on my clipboard?', {'what': 'clipboard'}),
    ])
    return t.format(app=app, d=dsaid), a


def gen_health(r):
    w, q = r.choice([('steps', 'How many steps have I done {d}?'), ('steps', 'Step count {d}?'), ('steps', 'How many steps did I do {d}?'),
                     ('distance', 'How far did I walk {d}?'), ('distance', 'What distance have I covered {d}?'),
                     ('distance', 'How many km did I walk {d}?'), ('sleep', 'How did I sleep {d}?'),
                     ('sleep', 'How many hours did I sleep {d}?'), ('sleep', 'Was my sleep any good {d}?'),
                     ('heart_rate', 'What was my heart rate {d}?'), ('heart_rate', 'What\'s my resting heart rate {d}?'),
                     ('workouts', 'What workouts did I do {d}?'), ('workouts', 'How long was my run {d}?'),
                     ('workouts', 'Show my workouts {d}')])
    d = r.choice(['last night', 'last night', 'on Sunday']) if w == 'sleep' else \
        r.choice(['today', 'yesterday', 'this week', 'last week', 'on Sunday', 'this month'])
    return q.format(d=d), {'what': w, 'when': d[3:] if d.startswith('on ') else d}


ROOMS = ['kitchen', 'living room', 'bedroom', 'hallway', 'bathroom', 'office', 'garden', 'landing', 'kids\' room']


def gen_smart_home(r):
    rm = r.choice(ROOMS)
    dev = r.choice(['fan', 'coffee machine', 'fairy lights', 'dehumidifier', 'telly', 'heater', 'porch light'])
    deg, pct, col = r.choice([18, 19, 20, 21, 22, 23]), r.choice([20, 30, 40, 50, 70]), r.choice(['blue', 'warm white', 'red', 'green'])
    scene = r.choice(['movie night', 'good morning', 'bedtime', 'away', 'dinner party', 'reading'])
    t, a = pick(r, [
        ('Turn on the {rm} lights', {'do': 'on'}), ('Switch the {dev} on', {'do': 'on'}), ('Lights on in the {rm}', {'do': 'on'}),
        ('Turn off the {rm} lights', {'do': 'off'}), ('Switch off the {dev}', {'do': 'off'}), ('Kill the lights in the {rm}', {'do': 'off'}),
        ('Open the {rm} blinds', {'do': 'open'}), ('Open the garage door', {'do': 'open'}),
        ('Close the {rm} curtains', {'do': 'close'}), ('Shut the blinds in the {rm}', {'do': 'close'}),
        ('Lock the front door', {'do': 'lock'}), ('Lock the back door', {'do': 'lock'}), ('Unlock the front door', {'do': 'unlock'}),
        ('Arm the house alarm', {'do': 'arm'}), ('Disarm the alarm system', {'do': 'disarm'}),
        ('Set the heating to {deg} degrees', {'do': 'set', 'value': f'{deg} degrees'}),
        ('Dim the {rm} lights to {pct}%', {'do': 'set', 'value': f'{pct}%'}),
        ('Make the {rm} lamp {col}', {'do': 'set', 'value': col}),
        ('Run the {scene} scene', {'do': 'run'}), ('Activate the {scene} scene', {'do': 'run'}),
        ('Is the {rm} light on?', {'do': 'state'}), ('Did I leave the heating on?', {'do': 'state'}),
        ('Is the front door locked?', {'do': 'state'}), ('What temperature is the {rm} at?', {'do': 'state'}),
    ])
    return t.format(rm=rm, dev=dev, deg=deg, pct=pct, col=col, scene=scene), a


def gen_birthdays(r):
    n = r.choice(NAMES)
    t, a = pick(r, [
        ('Remind me which day {n} was born on, the birthday', {'name': n}), ('Countdown to {n}\'s birthday in days?', {'name': n}),
        ('Which weekday is {n}\'s birthday on this year?', {'name': n}), ('Is {n}\'s birthday coming up soon?', {'name': n}),
        ('What\'s the date of {n}\'s birthday in my contacts?', {'name': n}),
        ('Whose birthday comes up next in my contacts?', {'within': 'next'}), ('Who\'s next to have a birthday?', {'within': 'next'}),
        ('Has anyone got a birthday this week?', {'within': 'week'}), ('Birthdays in the next seven days?', {'within': 'week'}),
        ('Which of my contacts have birthdays this month?', {'within': 'month'}), ('Any birthdays before the month is out?', {'within': 'month'}),
    ])
    return t.format(n=n), a


# --- Camera ---

LEFT = ['keys', 'glasses', 'wallet', 'phone charger', 'water bottle', 'headphones', 'umbrella', 'bike lock', 'reading glasses']


def gen_look(r):
    x = 'my ' + r.choice(LEFT)
    y = r.choice(['red cars', 'buses', 'people with dogs', 'cyclists', 'joggers', 'delivery vans'])
    w = r.choice(['this morning', 'on the way here', 'in the last hour', 'yesterday', 'at lunchtime'])
    ev = r.choice(['the cat jumping on the counter', 'the parcel being delivered', 'me parking the car', 'the kids leaving'])
    t, a = pick(r, [
        ('I\'ve lost {x}, you saw it earlier, where was it?', {'thing': x, 'earlier': True}),
        ('Last place your camera spotted {x}?', {'thing': x, 'earlier': True}),
        ('Did the camera catch where {x} ended up?', {'thing': x, 'earlier': True}),
        ('Can you find {x} in what the camera saw?', {'thing': x, 'earlier': True}),
        ('{x} have gone walkabout, where did you last see them {w}?', {'thing': x, 'earlier': True, 'when': w}),
        ('Count the {y} the camera saw {w}', {'thing': y, 'earlier': True, 'count': True, 'when': w}),
        ('How many {y} went past while you were watching?', {'thing': y, 'earlier': True, 'count': True}),
        ('Play me the clip of {ev}', {'thing': ev, 'earlier': True, 'show': 'clip'}),
        ('Show me a still of where {x} was', {'thing': x, 'earlier': True, 'show': 'photo'}),
        ('What time did the first of the {y} show up today?', {'thing': y, 'earlier': True, 'order': 'oldest', 'when': 'today'}),
        ('What was on the sign we passed at the station?', {'thing': 'the sign at the station', 'earlier': True}),
        ('What had been written on the whiteboard this morning?', {'thing': 'the whiteboard', 'earlier': True, 'when': 'this morning'}),
        ('For how long was the van parked outside?', {'thing': 'the van parked outside', 'earlier': True, 'measure': 'duration'}),
    ])
    return cap(t.format(x=x, y=y, w=w, ev=ev)), a


def gen_look_now(r):
    if r.random() < 0.5:
        q = r.choice(['What does {o} in front of me say?', 'Read {o} I\'m pointing at',
                      'Tell me about {o} in front of the camera', 'What\'s written on {o} right here?'])
        return q.format(o=r.choice(['the sign', 'the noticeboard', 'the menu', 'this poster', 'the timetable', 'the plaque',
                                    'the screen on the wall', 'the whiteboard'])), {}
    return r.choice(['What am I looking at?', 'What does this sign say?', 'Read the menu in front of me',
                     'What kind of tree is this in front of me?', 'What colour is this shirt?', 'Tell me what you see right now',
                     'Is the bus in front of me the number 12?', 'What breed is this dog here?', 'What does the board say?',
                     'No, that\'s a mug not a cup', 'Which way is the arrow on that sign pointing?', 'Is the light green yet?',
                     'What\'s written on this door?', 'What building is that in front of me?']), {}


WATCH = [('the bus turns up', 'the bus'), ('the postman comes', 'the postman'), ('a fox shows up', 'a fox'),
         ('my taxi pulls up', 'my taxi'), ('the baby wakes up', 'the baby'), ('someone comes to the door', 'someone at the door'),
         ('the kettle boils', 'the kettle'), ('a car parks on the drive', 'a car on the drive'),
         ('the dog gets on the sofa', 'the dog on the sofa'), ('the delivery van arrives', 'the delivery van')]


def gen_watch(r):
    cl, th = r.choice(WATCH)
    if r.random() < 0.3:
        return r.choice(['Tell me every time {c}', 'Let me know each time {c}', 'Every time you see {t}, tell me']
                        ).format(c=cl, t=th), {'thing': th, 'every': True}
    return r.choice(['Tell me when {c}', 'Let me know when {c}', 'Watch for {t}', 'Keep an eye out for {t}', 'Alert me if {c}',
                     'Shout when you see {t}', 'Give me a shout when {c}', 'Watch out for {t} for me']).format(c=cl, t=th), {'thing': th}


def gen_stop_watching(r):
    _, th = r.choice(WATCH)
    if r.random() < 0.6:
        return r.choice(['Stop watching for {t}', 'Stop the watch for {t}', 'You can stop looking out for {t}',
                         'No need to watch for {t} anymore']).format(t=th), {'thing': th}
    return r.choice(['Stop watching', 'Cancel the camera watch', 'Stop keeping an eye out', 'End the camera watch']), {}


def gen_list_watches(r):
    a = r.choice(['What are you watching for', 'Which camera watches are on', 'What am I having you look out for',
                  'List my camera watches', 'Are you watching for anything', 'What are you keeping an eye out for',
                  'Which watches have I got running', 'Tell me what the camera is looking out for', 'Any watches still active'])
    return a + r.choice(['?', ' right now?', ' at the moment?', ' with the camera?']), {}


def gen_camera(r):
    tm, s = r.randint(2, 15), r.choice([5, 10, 15, 20, 30])
    if r.random() < 0.4:
        o = r.choice(['the garden', 'this view', 'the kids playing', 'the whiteboard', 'my bike', 'the street', 'this plant'])
        if r.random() < 0.5:
            return r.choice(['Take a photo of {o}', 'Snap {o}', 'Get a picture of {o}', 'Photograph {o}']).format(o=o), {'take': 'photo'}
        if r.random() < 0.5:
            return r.choice(['Record a video of {o}', 'Film {o}', 'Shoot a clip of {o}']).format(o=o), {'take': 'video'}
        return r.choice(['Film {o} for {s} seconds', 'Record {s} seconds of {o}']).format(o=o, s=s), {'take': 'video', 'seconds': s}
    t, a = pick(r, [
        ('Turn the camera on', {'on': True}), ('Switch on the camera', {'on': True}), ('Start the live camera', {'on': True}),
        ('Camera off', {'on': False}), ('Turn the camera off', {'on': False}), ('Stop the camera', {'on': False}),
        ('Take a photo', {'take': 'photo'}), ('Snap a picture of this', {'take': 'photo'}),
        ('Take a picture of what\'s in front of me', {'take': 'photo'}), ('Photograph this', {'take': 'photo'}),
        ('Take a photo in {tm} seconds', {'take': 'photo', 'timer': tm}), ('Record a video', {'take': 'video'}),
        ('Film this', {'take': 'video'}), ('Record a {s} second video', {'take': 'video', 'seconds': s}),
        ('Film {s} seconds of this', {'take': 'video', 'seconds': s}),
        ('In {tm} seconds, record a {s} second clip', {'take': 'video', 'timer': tm, 'seconds': s}),
    ])
    return t.format(tm=tm, s=s), a


CAM_SET = [('switch to the front camera', {'lens': 'front'}), ('use the selfie camera', {'lens': 'front'}),
           ('use the back camera', {'lens': 'back'}), ('flip the camera', {'lens': 'flip'}), ('use the wide lens', {'lens': 'wide'}),
           ('switch to the telephoto lens', {'lens': 'tele'}), ('use macro for close-ups', {'lens': 'macro'}),
           ('go back to the main lens', {'lens': 'main'}), ('zoom in', {'zoom': 'in'}), ('zoom out a bit', {'zoom': 'out'}),
           ('zoom {z}x', {'zoom': '{z}'}), ('reset the zoom', {'zoom': 'reset'}), ('turn the flash on', {'flash': 'on'}),
           ('flash off', {'flash': 'off'}), ('put the flash on auto', {'flash': 'auto'}),
           ('make the camera picture brighter', {'brightness': 'brighter'}), ('make the camera darker', {'brightness': 'darker'}),
           ('set the camera brightness back to normal', {'brightness': 'normal'}),
           ('set a {t} second self-timer', {'timer': '{t}'}), ('turn off the self-timer', {'timer': 0}),
           ('more frames per second', {'frames': 'more'}), ('lower the frame rate', {'frames': 'fewer'}),
           ('set the frame rate to {f} per second', {'frames': '{f}'}), ('higher image detail', {'detail': 'higher'}),
           ('use low image detail to save battery', {'detail': 'low'}), ('set image detail to high', {'detail': 'high'})]


def gen_camera_setting(r):
    z, tm, f = r.choice([2, 3, 5]), r.choice([3, 5, 10]), r.choice([1, 2, 5, 10])

    def one(t, a):
        a = {k: (int(v.format(t=tm)) if k == 'timer' and isinstance(v, str) else
                 v.format(z=z, f=f) if isinstance(v, str) else v) for k, v in a.items()}
        return t.format(z=z, t=tm, f=f), a
    t1, a1 = one(*r.choice(CAM_SET))
    if r.random() < 0.35:
        t2, a2 = one(*r.choice(CAM_SET))
        if not set(a1) & set(a2):
            return cap(f'{t1} and {t2}'), {**a1, **a2}
    return cap(t1), a1


def gen_camera_app(r):
    m = r.choice(['photo', 'selfie', 'video'])
    v = r.choice(['Open', 'Launch', 'Bring up', 'Start'])
    o = r.choice(['the camera app', 'my phone\'s camera app', 'the normal camera app', 'the Camera app'])
    why = r.choice({'photo': ['so I can take a picture', 'to take a photo myself', 'in photo mode', ''],
                    'selfie': ['for a selfie', 'in selfie mode', 'so I can take a selfie myself', 'with the front camera for a selfie'],
                    'video': ['in video mode', 'so I can film', 'to record a video myself', 'so I can shoot a video']}[m])
    return f'{v} {o} {why}'.strip(), {'mode': m}


def gen_scan(r):
    v = r.choice(['Scan', 'Read', 'Open', 'Check', 'Decode'])
    o = r.choice(['this QR code', 'the barcode on this box', 'the code on the poster', 'the QR on the menu', 'the ticket barcode',
                  'the code on this parcel', 'the QR code on the table', 'this barcode', 'the code on the back of the book'])
    return r.choice(['{v} {o}', '{v} {o} for me', 'Can you {lv} {o}', 'What does {o} say? Scan it']).format(v=v, lv=v.lower(), o=o), {}


# --- Sidekick itself ---

def gen_find_phone(r):
    if r.random() < 0.4:
        return r.choice(['{f}stop the ringing', '{f}stop ringing', '{f}turn off the loud ringing', '{f}make the phone stop ringing',
                         '{f}stop that noise']).format(f=r.choice(['Found it, ', 'OK ', 'Got it, ', 'Right, ', 'That\'s enough, '])).capitalize(), \
            {'stop': True}
    a = r.choice(['I can\'t find my phone', 'Where\'s my phone', 'My phone is lost somewhere in the house', 'I\'ve lost my mobile',
                  'The phone\'s down the sofa somewhere'])
    b = r.choice(['make it ring', 'ring it loudly', 'make it beep', 'play a loud sound on it', 'make it ring at full volume'])
    return f'{a}, {b}', {}


def gen_speech_speed(r):
    p = r.choice([60, 70, 80, 90, 110, 120, 130, 150, 175])
    if r.random() < 0.4:
        ch = r.choice(['faster', 'slower'])
        v = r.choice(['Read your answers', 'Say things', 'Read things out', 'Do your talking', 'Narrate'])
        return f'{v} a touch {ch}' + r.choice(['', ' from now on', ' when you answer', ' for me']), {'change': ch}
    t, a = pick(r, [
        ('Pick up the pace when you talk', {'change': 'faster'}), ('Your voice could go quicker', {'change': 'faster'}),
        ('Turn your talking speed up', {'change': 'faster'}), ('Bring your speaking pace down a notch', {'change': 'slower'}),
        ('Ease off the speed when you speak', {'change': 'slower'}), ('Lower your talking speed', {'change': 'slower'}),
        ('Put your voice speed back to the default', {'change': 'normal'}), ('Reset how fast you talk', {'change': 'normal'}),
        ('Dial your speaking rate to {p} percent', {'percent': p}), ('Make your voice run at {p}% speed', {'percent': p}),
    ])
    return t.format(p=p), a


def gen_listening(r):
    if r.random() < 0.5:
        on_ = r.random() < 0.5
        v = r.choice(['Start', 'Begin', 'Turn on']) if on_ else r.choice(['Stop', 'Quit', 'Turn off', 'Pause'])
        o = r.choice(['listening to the conversation', 'listening in', 'listening to what people are saying',
                      'listening to the room', 'listening to the meeting'])
        return f'{v} {o}', {'on': on_}
    t, a = pick(r, [
        ('Start listening', {'on': True}), ('Listen to the conversation', {'on': True}), ('Turn listening on', {'on': True}),
        ('Listen to what\'s being said around me', {'on': True}), ('Start listening in', {'on': True}),
        ('Stop listening', {'on': False}), ('Stop listening to us', {'on': False}), ('Turn off listening', {'on': False}),
        ('Don\'t listen to this conversation', {'on': False}), ('Turn on live captions', {'on': True, 'captions': True}),
        ('Show subtitles for what people are saying', {'on': True, 'captions': True}),
        ('Caption the people talking', {'on': True, 'captions': True}),
        ('Put what they\'re saying on screen in big text', {'on': True, 'captions': True}),
    ])
    return t, a


SET_ROWS = [
    (['Turn off the wake word', 'Stop listening for your wake word'], {'do': 'off', 'setting': 'wake_word'}),
    (['Change the wake word to {w}', 'Make {w} your wake word'], {'do': 'set', 'setting': 'wake_word', 'value': '{w}'}),
    (['Stop speaking your answers out loud', 'Don\'t read your answers aloud anymore'], {'do': 'off', 'setting': 'speak_answers'}),
    (['Speak your answers out loud from now on'], {'do': 'on', 'setting': 'speak_answers'}),
    (['Turn on app lock', 'Lock Sidekick with my fingerprint'], {'do': 'on', 'setting': 'app_lock'}),
    (['Turn off online lookup', 'Don\'t go online for answers anymore'], {'do': 'off', 'setting': 'online_lookup'}),
    (['Allow online lookups again', 'Switch online lookup back on'], {'do': 'on', 'setting': 'online_lookup'}),
    (['Go off the record', 'Turn on off the record'], {'do': 'on', 'setting': 'off_the_record'}),
    (['Turn on quiet hours', 'Switch quiet hours on'], {'do': 'on', 'setting': 'quiet_hours'}),
    (['Start quiet hours at {t}', 'Quiet hours should begin at {t}'], {'do': 'set', 'setting': 'quiet_hours_start', 'value': '{t}'}),
    (['End quiet hours at {t}'], {'do': 'set', 'setting': 'quiet_hours_end', 'value': '{t}'}),
    (['Keep videos for {k}', 'Only keep camera videos for {k}'], {'do': 'set', 'setting': 'keep_video', 'value': '{k}'}),
    (['Keep audio recordings for {k}'], {'do': 'set', 'setting': 'keep_audio', 'value': '{k}'}),
    (['Delete the last hour of what you\'ve saved', 'Forget everything from the last hour'], {'setting': 'delete_last_hour'}),
    (['Forget the last {m} minutes', 'Delete what you recorded in the last {m} minutes'], {'setting': 'delete_range', 'minutes': '{m}'}),
    (['Delete everything you saved today', 'Wipe today\'s memories'], {'setting': 'delete_today'}),
    (['Delete all your memories of me', 'Erase everything you\'ve saved about me'], {'setting': 'delete_everything'}),
    (['Delete my location history', 'Wipe where I\'ve been from your memory'], {'setting': 'delete_location_history'}),
    (['Stop remembering conversations', 'Don\'t keep my conversations anymore'], {'do': 'off', 'setting': 'remember_conversations'}),
    (['Save the photos you take to my gallery'], {'do': 'on', 'setting': 'save_photos_to_gallery'}),
    (['Set yourself as the default assistant on this phone'], {'do': 'on', 'setting': 'phone_assistant'}),
    (['Turn on consent mode'], {'do': 'on', 'setting': 'consent_mode'}),
    (['Stop remembering where I go', 'Turn off location memory'], {'do': 'off', 'setting': 'location_memory'}),
    (['Back up my data now', 'Run a backup right now'], {'setting': 'back_up_now'}),
    (['Export all my data'], {'setting': 'export_data'}),
    (['Turn off follow-up suggestions', 'Stop suggesting follow-up questions'], {'do': 'off', 'setting': 'suggest_follow_ups'}),
    (['Switch the app language to {l}', 'Change Sidekick\'s language to {l}'], {'do': 'set', 'setting': 'app_language', 'value': '{l}'}),
    (['What\'s my wake word set to?'], {'do': 'get', 'setting': 'wake_word'}),
    (['Is online lookup on?'], {'do': 'get', 'setting': 'online_lookup'}),
    (['How long do you keep audio?'], {'do': 'get', 'setting': 'keep_audio'}),
    (['List all your settings', 'Show me every setting'], {'do': 'list', 'setting': 'all'}),
    (['Turn on driving mode'], {'do': 'on', 'setting': 'driving_walking_mode'}),
    (['Let me answer calls by voice'], {'do': 'on', 'setting': 'answer_calls_by_voice'}),
    (['Use the better models'], {'do': 'on', 'setting': 'better_models'}),
    (['Download the picture model'], {'setting': 'download_picture_model'}),
    (['Delete the picture model to free up space'], {'setting': 'delete_picture_model'}),
    (['Stop filming when the phone is locked'], {'do': 'off', 'setting': 'film_when_locked'}),
    (['Announce who\'s calling', 'Say the caller\'s name out loud when my phone rings', 'Tell me who is ringing before I pick up',
      'Read out who is calling me', 'When a call comes in, say who it is'], {'do': 'on', 'setting': 'say_who_is_calling'}),
    (['Stop announcing who\'s calling', 'Don\'t say the caller\'s name any more'], {'do': 'off', 'setting': 'say_who_is_calling'}),
    (['Do you announce callers at the moment?'], {'do': 'get', 'setting': 'say_who_is_calling'}),
    (['Turn on work hours', 'Switch work hours on'], {'do': 'on', 'setting': 'work_hours'}),
    # The saved history of the last hour, never a calendar event (delete_event) or the chat (new_chat).
    (['Delete the last hour', 'Scrub the past hour from what you keep', 'Get rid of the last hour of history',
      'That last hour, delete it from your memory'], {'setting': 'delete_last_hour'}),
    # Switches asked in other languages: the setting and on or off are the same.
    (['Activa el bloqueo de la aplicación', 'Schalte die App-Sperre ein', 'Active le verrouillage de l\'application',
      'Attiva il blocco dell\'app', 'アプリのロックをオンにして', 'Włącz blokadę aplikacji'], {'do': 'on', 'setting': 'app_lock'}),
    (['Desactiva la palabra de activación', 'Schalte das Aktivierungswort aus', 'Désactive le mot d\'activation',
      'Disattiva la parola di attivazione', 'ウェイクワードをオフにして', 'Wyłącz słowo wybudzające'], {'do': 'off', 'setting': 'wake_word'}),
    (['Deja de decir las respuestas en voz alta', 'Lies deine Antworten nicht mehr vor', 'Arrête de lire tes réponses à voix haute',
      '答えを読み上げるのをやめて'], {'do': 'off', 'setting': 'speak_answers'}),
    (['Activa las horas de silencio', 'Schalte die Ruhezeiten ein', 'Active les heures calmes', 'Zet de stille uren aan',
      'Ativa as horas de silêncio'], {'do': 'on', 'setting': 'quiet_hours'}),
    (['Deja de recordar las conversaciones', 'Merk dir keine Gespräche mehr', 'Ne garde plus mes conversations',
      'Przestań zapamiętywać rozmowy'], {'do': 'off', 'setting': 'remember_conversations'}),
    (['Di quién llama cuando suene el teléfono', 'Sag an, wer anruft', 'Annonce qui m\'appelle'], {'do': 'on', 'setting': 'say_who_is_calling'}),
    (['My work hours start at {t}'], {'do': 'set', 'setting': 'work_hours_start', 'value': '{t}'}),
    (['Work hours should finish at {t}'], {'do': 'set', 'setting': 'work_hours_end', 'value': '{t}'}),
]


def gen_app_setting(r):
    ts, a = r.choice(SET_ROWS)
    w, tm, k, m, lng = (r.choice(['Hey Pip', 'Computer', 'Okay Buddy']), r.choice(['10pm', '22:30', '11 at night', '9pm']),
                        r.choice(['7 days', 'a month', 'two weeks', '48 hours']), r.choice([5, 10, 15, 20, 30, 45]), r.choice(LANGS))
    a = {key: (int(v.format(m=m)) if key == 'minutes' else v.format(w=w, t=tm, k=k, l=lng)) if isinstance(v, str) else v
         for key, v in a.items()}
    return r.choice(ts).format(w=w, t=tm, k=k, m=m, l=lng), a


HELP_ROWS = [
    ('features', ['What can you do?', 'What features have you got?', 'How do I use the camera button?', 'What does the mic button do?',
                  'How does the Memory screen work?', 'How do I share a photo with you?', 'How do I send you a file?',
                  'What does the little eye icon mean?', 'Where do I find my saved notes in the app?', 'How do I stop you mid-answer?']),
    ('settings', ['Which setting makes you use less battery?', 'What should I change so you answer quicker?',
                  'Which setting stops you talking out loud?']),
    ('version', ['What version are you?', 'Are there any updates for you?', 'What\'s new in this version?', 'Is this app up to date?',
                 'Which version of Sidekick is this?']),
    ('resources', ['How much space are your models taking?', 'What languages have I downloaded?', 'What can I delete to free up space?']),
    ('permissions', ['What permissions have I given you?', 'Which permissions are switched on for you?',
                     'Can you see my contacts, have I allowed that?', 'Which of my apps are you allowed to read?']),
    ('recent', ['What was that error just now?', 'What did that card mean?', 'What was the note you just showed?']),
    ('sources', ['Where did that answer come from?', 'Which sites did you use for that?', 'What did you search for that answer?']),
    ('off_the_record', ['What does off the record do?', 'What happens when I go off the record?']),
    ('quiet_hours', ['What are quiet hours?', 'How do quiet hours work?']),
    ('consent_mode', ['What does consent mode mean?', 'What is consent mode for?']),
    ('wake_word', ['What does the wake word setting do?']),
    ('online_lookup', ['What is online lookup?', 'What happens if I turn online lookup off?']),
    ('location_memory', ['What does location memory keep?']),
    ('app_lock', ['How does the app lock work?']),
]


def gen_help(r):
    about, ts = r.choice(HELP_ROWS)
    return r.choice(ts), {'about': about}


def gen_new_chat(r):
    v = r.choice(['Start', 'Open', 'Begin', 'Give me', 'I want'])
    o = r.choice(['a new chat', 'a fresh conversation', 'a blank chat', 'a clean chat', 'a new conversation'])
    c = r.choice(['Clear this chat', 'Wipe the chat from the screen', 'Clear the conversation', 'Empty the chat window',
                  'Get rid of this conversation on screen', 'Clean the screen'])
    return r.choice(['{v} {o}', '{c}', '{c} and {lv} {o}', 'Let\'s start over, {lc}']).format(v=v, lv=v.lower(), o=o, c=c, lc=c.lower()), {}


def gen_repeat(r):
    a = r.choice(['Say that again', 'Repeat that', 'Read your last answer out loud', 'Say that one more time', 'Read that out to me',
                  'Repeat your last answer', 'Read the answer aloud', 'Go over that again', 'Say your answer again',
                  'Read me what you just wrote'])
    return r.choice(['{a}', 'Sorry, I missed that. {a}', 'What was that? {a}', 'I didn\'t catch it, {la}', '{a}, slowly']
                    ).format(a=a, la=a[:1].lower() + a[1:]), {}


def gen_play_recording(r):
    n, ev = r.choice(NAMES), r.choice(['lunch', 'the meeting', 'the doctor\'s', 'the school assembly', 'the call', 'the talk'])
    return r.choice(['Play back what {n} said at {e}', 'Let me hear the recording from {e} again', 'Play the recording of {n}\'s talk',
                     'Replay what was said just now', 'I want to hear what {n} said again, play it',
                     'Play me the bit where {n} talked about the dates']).format(n=n, e=ev), {}


def gen_feedback(r):
    c = r.choice(['your answers are too long', 'the mic button is hard to find', 'you keep mishearing my name',
                  'the dark mode colours are hard to read', 'you took ages to answer that', 'I love the new camera feature',
                  'the settings page is confusing', 'it would be great if you could read PDFs aloud', 'your voice sounds robotic',
                  'the font in the chat is too small', 'you crashed when I sent a photo', 'the memory page is brilliant'])
    if r.random() < 0.5:
        return r.choice(['Tell the developers {c}', 'Send feedback that {c}', 'Let your makers know {c}', 'Pass this on to the team: {c}']
                        ).format(c=c), {'text': c, 'send': True}
    return cap(r.choice(['{c}', 'Just so you know, {c}', 'Honestly, {c}', 'Feedback: {c}', 'I have to say {c}']).format(c=c)), \
        {'text': c, 'send': False}


def gen_missed(r):
    app = r.choice(['Slack', 'WhatsApp', 'Teams', 'Instagram', 'the school app', 'Telegram', 'Outlook', 'Signal', 'Duolingo',
                    'Strava', 'the banking app', 'LinkedIn', 'Messenger', 'Reddit', 'the news app'])
    n, m = r.choice(NAMES), r.choice([15, 20, 30, 45, 60, 90])
    hs, hm = r.choice([('an hour', 60), ('two hours', 120), ('half an hour', 30), ('three hours', 180), ('an hour and a half', 90)])
    s, iso = r.choice(SINCE)
    x = r.choice(['my parcel', 'the dentist appointment', 'my flight', 'the refund', 'the school pickup'])
    t, a = pick(r, [
        ('What did I miss?', {'do': 'summary'}), ('Catch me up', {'do': 'summary'}),
        ('What came in while I was in the meeting?', {'do': 'summary'}), ('Anything happen while I was at lunch?', {'do': 'summary'}),
        ('Fill me in on what came in while I was busy', {'do': 'summary'}), ('Anything from {app} while I was away?', {'do': 'summary', 'from': app}),
        ('What did {n} send while I was out?', {'do': 'summary', 'from': n}), ('What came in since {s}?', {'do': 'summary', 'since': iso}),
        ('Did a notification come in about {x}?', {'about': x}), ('Any notification about {x}?', {'about': x}),
        ('Clear my notifications', {'do': 'clear'}), ('Dismiss all the notifications', {'do': 'clear'}),
        ('Clear everything from {app}', {'do': 'clear', 'from': app}),
        ('Snooze my notifications for {m} minutes', {'do': 'snooze', 'minutes': m}),
        ('Snooze {app} notifications for {m} minutes', {'do': 'snooze', 'from': app, 'minutes': m}),
        ('Mute {app} for {m} minutes', {'do': 'snooze', 'from': app, 'minutes': m}),
        ('Quiet {app}\'s notifications for the next {m} minutes', {'do': 'snooze', 'from': app, 'minutes': m}),
        ('Pause the pings from {app} for {m} minutes', {'do': 'snooze', 'from': app, 'minutes': m}),
        ('No {app} alerts for {m} minutes please', {'do': 'snooze', 'from': app, 'minutes': m}),
        ('Hold {app} notifications for {hs}', {'do': 'snooze', 'from': app, 'minutes': hm}),
        ('Silence {app} for {hs}, leave the rest alone', {'do': 'snooze', 'from': app, 'minutes': hm}),
        ('Snooze all my notifications for {hs}', {'do': 'snooze', 'minutes': hm}),
        ('Clear the {app} notifications', {'do': 'clear', 'from': app}),
        ('What did I miss on {app}?', {'do': 'summary', 'from': app}),
    ])
    return t.format(app=app, n=n, s=s, x=x, m=m, hs=hs), a


def gen_activity(r):
    n = r.choice(NAMES)
    sp, f, to = r.choice(SPANS[:3])
    ev = r.choice(['dentist', 'team lunch', 'yoga class', 'flat viewing'])
    t, a = pick(r, [
        ('Did you send the message to {n}?', {'kind': 'message', 'about': n}), ('Did you text {n}?', {'kind': 'message', 'about': n}),
        ('Did you email {n} like I asked?', {'kind': 'email', 'about': n}), ('Did you set my alarm?', {'kind': 'alarm'}),
        ('Did you add the {ev} to my calendar?', {'kind': 'calendar', 'about': ev}),
        ('What did you change in my settings {sp}?', {'kind': 'setting', 'from': f, 'to': to}),
        ('What have you done for me {sp}?', {'from': f, 'to': to}), ('Did you save {n}\'s number?', {'kind': 'contact', 'about': n}),
        ('Which reminders did you set {sp}?', {'kind': 'reminder', 'from': f, 'to': to}),
        ('Did you actually call {n}?', {'kind': 'call', 'about': n}),
        ('Did the WhatsApp to {n} go through?', {'kind': 'message', 'app': 'WhatsApp', 'about': n}),
        ('What did you delete {sp}?', {'from': f, 'to': to}),
    ])
    return t.format(n=n, sp=sp, ev=ev), a


# --- Maths and conversions ---

def gen_calculate(r):
    a, b, c = r.randint(12, 99), r.randint(3, 40), r.randint(2, 9)
    sq = r.choice([144, 169, 225, 289, 361, 529, 784, 2025, 1764])
    x = r.choice([240, 360, 85, 1250, 64, 499, 732])
    f = r.choice([2.5, 4.5, 12.75, 3.2, 19.99])
    q, e = r.choice([
        (f'{a} multiplied by {b}, then add {c}', f'{a}*{b}+{c}'), (f'Divide {a * c} by {c} for me', f'{a * c}/{c}'),
        (f'Work out {b} percent of {x}', f'{b}%*{x}'),
        (f'I need the square root of {sq}', f'sqrt({sq})'), (f'Multiply {a} by itself', f'{a}^2'),
        (f'Raise {c} to the {c + 2}th power', f'{c}^{c + 2}'), (f'Do {a} add {b} lots of {c}', f'{a}+{b}*{c}'),
        (f'Bracket {a} plus {b}, then multiply the lot by {c}', f'({a}+{b})*{c}'),
        (f'Total of {a}, {b} and {c}?', f'{a}+{b}+{c}'), (f'Subtract {b} from {a * 10}', f'{a * 10}-{b}'),
        (f'{x} divided between {c} people is how much each?', f'{x}/{c}'),
        (f'Quick sum: {f} times {c}', f'{f}*{c}'), (f'My calculator\'s dead, what\'s {a} times {b}?', f'{a}*{b}'),
        (f'Check this for me: {a * 7} minus {b} minus {c}', f'{a * 7}-{b}-{c}'),
        (f'Can you do {a} x {b} in your head?', f'{a}*{b}'), (f'Sum up {a} + {b} + {c} + {a}', f'{a}+{b}+{c}+{a}'),
        (f'What do I get if I multiply {f} by {b}?', f'{f}*{b}'), (f'{b}% of {x * 10}, exactly please', f'{b}%*{x * 10}'),
    ])
    return q, {'expression': e}


UNITS = [('miles', 'km'), ('kilometres', 'miles'), ('grams', 'ounces'), ('cups of flour', 'grams'), ('cups of sugar', 'grams'),
         ('litres', 'pints'), ('inches', 'cm'), ('euros', 'pounds'), ('dollars', 'yen'), ('feet', 'metres'), ('kg', 'stone'),
         ('mph', 'km/h'), ('tablespoons of butter', 'grams'), ('MB', 'GB'), ('minutes', 'hours'), ('square feet', 'square metres'),
         ('fluid ounces', 'millilitres'), ('Swiss francs', 'euros'), ('pounds', 'kilos'), ('acres', 'hectares'),
         ('kilometers', 'miles'), ('liters', 'gallons')]
TEMPS = [('fahrenheit', 'celsius'), ('degrees Celsius', 'Fahrenheit'), ('°F', '°C')]


def gen_convert(r):
    if r.random() < 0.2:
        f, t = r.choice(TEMPS)
        n = r.choice([20, 35, 68, 75, 90, 100, 180, 200, 220, 350])
    else:
        f, t = r.choice(UNITS)
        n = r.choice([2, 3, 5, 8, 10, 12, 15, 20, 25, 40, 50, 75, 100, 150, 250, 2.5, 0.5, 1500])
    return r.choice(['The recipe says {n} {f}, what is that in {t}?', 'I\'ve got {n} {f}. Express that in {t}',
                     'Turn {n} {f} into {t} for me', 'The sign says {n} {f}; how many {t} is that?',
                     '{n} {f}, roughly how many {t}?', 'Work out {n} {f} as {t}', 'Need {n} {f} converted to {t}',
                     'Quick conversion: {n} {f} to {t}']).format(n=n, f=f, t=t), {'amount': n, 'from': f, 'to': t}


def gen_run_js(r):
    n = r.choice([10, 12, 15, 20, 25, 30])
    y = r.choice([2027, 2028, 2029, 2030])
    xs = r.sample(range(3, 99), r.randint(5, 8))
    lst = ', '.join(map(str, xs))
    q, code = r.choice([
        (f'List the first {n} prime numbers', f'const p=[];for(let n=2;p.length<{n};n++){{if(p.every(d=>n%d))p.push(n)}}p'),
        (f'Give me the primes, the first {n} of them', f'const p=[];for(let n=2;p.length<{n};n++){{if(p.every(d=>n%d))p.push(n)}}p'),
        (f'Find Fibonacci number {n}', f'let a=0,b=1;for(let i=0;i<{n};i++)[a,b]=[b,a+b];a'),
        (f'How many digits does 2 to the power of {n * 10} have?', f'(2n**{n * 10}n).toString().length'),
        (f'Count how many whole numbers up to {n * 100} divide by 7', f'let c=0;for(let i=1;i<={n * 100};i++)if(i%7===0)c++;c'),
        (f'How many Friday the 13ths are there in {y}?', f'let c=0;for(let m=0;m<12;m++)if(new Date({y},m,13).getDay()===5)c++;c'),
        (f'Mean of this list please: {lst}', f'const xs=[{lst}];xs.reduce((a,b)=>a+b,0)/xs.length'),
        (f'Put these in order, lowest first: {lst}', f'[{lst}].sort((a,b)=>a-b)'),
        (f'Write out every digit of {n}!', f'let f=1n;for(let i=2n;i<={n}n;i++)f*=i;f.toString()'),
        (f'Add up all the whole numbers from 1 to {n * 50}', f'let s=0;for(let i=1;i<={n * 50};i++)s+=i;s'),
        (f'Count the Mondays in {y}', f'let c=0;for(let d=new Date({y},0,1);d.getFullYear()==={y};d.setDate(d.getDate()+1))if(d.getDay()===1)c++;c'),
        (f'Which numbers in {lst} are even?', f'[{lst}].filter(x=>x%2===0)'),
    ])
    return q, {'code': code}


# --- Memory, notes, contacts ---

FACTS = ['my locker number is 214', 'I parked on level 3', 'my niece is called Ada', 'I\'m allergic to penicillin',
         'the spare key is in the blue pot', 'my bike lock code is 4471', 'my blood type is O negative',
         'Femi\'s daughter is called Tolu', 'I take my coffee black', 'my passport expires in March 2029',
         'my gym is on Mill Road', 'I\'m vegan now', 'my landlord is called Mr Pereira', 'the boiler was serviced in May']


def gen_remember(r):
    f = r.choice(FACTS)
    k = r.randrange(4)
    if k == 0:
        return cap(f), {'do': 'remember', 'fact': f}
    if k == 1:
        return r.choice(['Forget that {f}', 'Delete the fact that {f}', 'You can forget that {f}', 'Remove "{f}" from your memory',
                         'That\'s no longer true, forget that {f}', 'Stop remembering that {f}', 'Drop what you saved about this: {f}',
                         'Please forget {f}']).format(f=f), {'do': 'forget', 'fact': f}
    return r.choice(['Remember that {f}', 'Note for later: {f}, keep it in mind', 'Please remember {f}', 'Keep in mind that {f}',
                     'Don\'t forget that {f}', 'Save this: {f}']).format(f=f), {'do': 'remember', 'fact': f}


NOTE_TEXT = ['ideas for the garden: raised beds and a bench', 'gift list: book for Jo, scarf for Mum',
             'the plumber said the valve needs replacing', 'films to watch: Paddington 2, Amélie',
             'wifi at the cottage is SeaView2026', 'ask the GP about the rash', 'pack the charger and passports']
NOTE_ABOUT = ['the garden', 'the wedding', 'packing', 'book ideas', 'the car', 'Christmas presents', 'the plumber']


def gen_note(r):
    t, ab, ti = r.choice(NOTE_TEXT), r.choice(NOTE_ABOUT), r.choice(['Shopping', 'Garden ideas', 'Packing list', 'Ideas'])
    add = r.choice(['tomatoes', 'a bird feeder', 'sun cream', 'call the florist'])
    q, a = pick(r, [
        ('Make a note: {t}', {'do': 'new', 'text': t}), ('Write a new note saying {t}', {'do': 'new', 'text': t}),
        ('Note down {t}', {'do': 'new', 'text': t}), ('New note: {t}', {'do': 'new', 'text': t}),
        ('Jot this down: {t}', {'do': 'new', 'text': t}), ('Make a note called {ti}: {t}', {'do': 'new', 'title': ti, 'text': t}),
        ('Find my note about {ab}', {'do': 'find', 'about': ab}), ('Search my notes for {ab}', {'do': 'find', 'about': ab}),
        ('Read me my note on {ab}', {'do': 'find', 'about': ab}), ('Read my notes', {'do': 'find'}),
        ('Add {add} to my {ab} note', {'do': 'append', 'about': ab, 'text': add}),
        ('Change my {ab} note to say {t}', {'do': 'change', 'about': ab, 'text': t}),
        ('Delete the note about {ab}', {'do': 'delete', 'about': ab}),
        ('Keep this picture for later', {'do': 'keep', 'of': 'attached'}), ('Save this screenshot so I can find it again', {'do': 'keep', 'of': 'attached'}),
        ('Keep what I copied', {'do': 'keep', 'of': 'copied'}), ('Save the text I just copied for later', {'do': 'keep', 'of': 'copied'}),
    ])
    a = {k: (v.format(t=t, ab=ab, ti=ti, add=add) if isinstance(v, str) else v) for k, v in a.items()}
    return q.format(t=t, ab=ab, ti=ti, add=add), a


FULL_NAMES = ['Teodor Novak', 'Mabel Hart', 'Idris Bello', 'Wren Fairley', 'Kwame Asante', 'Zofia Lis', 'Anouk de Vries',
              'Callum Reid', 'Elif Kaya', 'Bram Jansen', 'Saoirse Byrne', 'Dr Okafor', 'Rosa Pellegrini']
PHONES = ['07700 900123', '07700 900456', '+44 7700 900981', '555-0134', '0161 496 0233', '+1 202 555 0188', '07700 900777']


def email_of(n):
    return n.lower().replace('dr ', '').replace(' ', '.') + '@example.com'


def gen_add_contact(r):
    nm, ph = r.choice(FULL_NAMES), r.choice(PHONES)
    em, bd = email_of(nm), r.choice(['12 March', '3 May', '28 November', '1 January', '19 August'])
    ad = r.choice(['14 Mill Lane, Leeds', '2 Harbour Row', 'Flat 3, 9 Elm Road'])
    t, a = pick(r, [
        ('Add {nm} to my contacts, number {ph}', {'name': nm, 'phone': ph}), ('Save {ph} as {nm}', {'name': nm, 'phone': ph}),
        ('New contact: {nm}, {ph}', {'name': nm, 'phone': ph}), ('Add a contact for {nm} with email {em}', {'name': nm, 'email': em}),
        ('Save {nm}\'s number, it\'s {ph}', {'name': nm, 'phone': ph}),
        ('Create a contact called {nm}, phone {ph}, birthday {bd}', {'name': nm, 'phone': ph, 'birthday': bd}),
        ('Add {nm} to my contacts: {em}, lives at {ad}', {'name': nm, 'email': em, 'address': ad}),
        ('Put {nm} in my phone book, {ph}', {'name': nm, 'phone': ph}),
    ])
    return t.format(nm=nm, ph=ph, em=em, bd=bd, ad=ad), a


def gen_change_contact(r):
    n, ph = r.choice(NAMES), r.choice(PHONES)
    em, co = email_of(n), r.choice(['Northwind', 'the council', 'Acorn Dental', 'Bright Labs'])
    nn = r.choice([f'{n} Okafor', f'{n} from work', f'{n} B'])
    bd, ad = r.choice(['12 March', '3 May', '28 November']), r.choice(['14 Mill Lane, Leeds', '2 Harbour Row'])
    t, a = pick(r, [
        ('Change {n}\'s number to {ph}', {'name': n, 'phone': ph}), ('Update {n}\'s email to {em}', {'name': n, 'email': em}),
        ('{n} has a new number, it\'s {ph}', {'name': n, 'phone': ph}), ('Rename {n} to {nn} in my contacts', {'name': n, 'new_name': nn}),
        ('{n} works at {co} now, update the contact', {'name': n, 'company': co}),
        ('Add {ad} as {n}\'s address', {'name': n, 'address': ad}), ('Put {n}\'s birthday in as {bd}', {'name': n, 'birthday': bd}),
        ('Edit {n}\'s contact: new email {em}', {'name': n, 'email': em}),
    ])
    return t.format(n=n, ph=ph, em=em, co=co, nn=nn, bd=bd, ad=ad), a


def gen_delete_contact(r):
    n = r.choice(NAMES + FULL_NAMES)
    return r.choice(['Delete {n} from my contacts', 'Remove {n} from my phone book', 'Get rid of the contact {n}',
                     'Delete the contact for {n}', 'Take {n} out of my contacts', 'erase {n} from my contacts']).format(n=n), {'name': n}


def gen_contact(r):
    n = r.choice(NAMES + FULL_NAMES)
    return r.choice(['What\'s {n}\'s number?', 'Give me {n}\'s email', 'Have I got {n} in my contacts?', 'What\'s {n}\'s mobile?',
                     'Do I have a number for {n}?', 'Find {n}\'s phone number', '{n}\'s email address please',
                     'Who is {n} in my contacts?']).format(n=n), {'name': n}


def gen_translate(r):
    lang = r.choice(LANGS)
    text = r.choice(['where is the train station', 'thank you very much', 'two coffees please', 'I am allergic to nuts',
                     'how much does this cost', 'can we have the bill', 'my bag has been stolen', 'is this seat free',
                     'good morning, nice to meet you', 'which platform for the airport'])
    k = r.randrange(5)
    if k == 0:
        return r.choice(['Help me talk to this {l} speaker', 'Be my interpreter for {l}', 'I need to talk to someone in {l}, interpret for us',
                         'Interpret between me and him, he speaks {l}']).format(l=lang), {'to': lang, 'talk': True}
    if k == 1:
        return r.choice(['Subtitle this video in {l}', 'Translate what\'s playing into {l}', 'Give me {l} subtitles for this video']
                        ).format(l=lang), {'to': lang, 'playing': True}
    if k == 2:
        return r.choice(['Download {l} for offline use', 'Get {l} so it works offline', 'Make {l} available without internet']
                        ).format(l=lang), {'to': lang, 'offline': True}
    if k == 3:
        return r.choice(['Translate this sign into {l}', 'What does this menu say in {l}?', 'Translate the photo into {l}']
                        ).format(l=lang), {'to': lang}
    return r.choice(['How do you say "{t}" in {l}?', 'Translate "{t}" into {l}', 'What\'s "{t}" in {l}?', '{l} for "{t}"',
                     'Say "{t}" in {l}', 'Tell the waiter "{t}" in {l}', 'how do i say {t} in {l}']).format(t=text, l=lang), \
        {'text': text, 'to': lang}


def gen_interpreter(r):
    l1, l2 = r.sample(LANGS, 2)
    t, a = pick(r, [
        ('Stop interpreting', {'stop': True}), ('End the interpreter', {'stop': True}), ('We\'re done, stop translating for us', {'stop': True}),
        ('Turn the interpreter off', {'stop': True}), ('Change the other language to {a}', {'to': l1}),
        ('Actually he speaks {a}', {'to': l1}), ('Switch the interpreter to {a}', {'to': l1}), ('She\'s speaking {a}, not {b}', {'to': l1}),
    ])
    return t.format(a=l1, b=l2), a


# --- Screen, files, mail ---

def gen_file_action(r):
    nm = r.choice(['Tax 2026', 'Boiler manual', 'Lease signed', 'Holiday tickets', 'Car insurance', 'Payslip October', 'Kitchen plans'])
    fo = r.choice(['Receipts', 'Work', 'Holiday', 'Family', 'Documents', 'Bills', 'Garden', 'Kids'])
    t, a = pick(r, [
        ('Share that file', {'do': 'share'}), ('Share the photo you found', {'do': 'share'}),
        ('Rename it to {nm}', {'do': 'rename', 'name': nm}), ('Call that file {nm}', {'do': 'rename', 'name': nm}),
        ('Move it to the {fo} folder', {'do': 'move', 'folder': fo}), ('Put that file in {fo}', {'do': 'move', 'folder': fo}),
        ('Put that photo in my {fo} album', {'do': 'album', 'folder': fo}), ('Add it to the {fo} album', {'do': 'album', 'folder': fo}),
        ('Delete that file from my phone', {'do': 'delete'}), ('Get rid of that photo from the phone', {'do': 'delete'}),
        ('Favourite that picture', {'do': 'favourite'}), ('Favorite this photo', {'do': 'favourite'}), ('Open that file', {'do': 'open'}),
        ('Open the PDF you found', {'do': 'open'}),
    ])
    return t.format(nm=nm, fo=fo), a


FORMATS = [('PDF', 'pdf'), ('Word document', 'word'), ('Word doc', 'word'), ('spreadsheet', 'spreadsheet'), ('CSV', 'csv'),
           ('text file', 'text'), ('Markdown file', 'markdown'), ('web page', 'html'), ('JSON file', 'json'), ('slide deck', 'slides'),
           ('presentation', 'slides'), ('Excel sheet', 'spreadsheet'), ('rich text file', 'rtf')]


def gen_save_as(r):
    fw, fv = r.choice(FORMATS)
    nm = r.choice(['packing list', 'budget', 'trip plan', 'reading list', 'meeting notes'])
    k = r.randrange(5)
    if k < 2:
        t = r.choice(['Save that as a {f}', 'Turn your last answer into a {f}', 'Export that to a {f}', 'Make a {f} of what you just said',
                      'Put that answer in a {f}'])
        return t.format(f=fw), {'format': fv, 'content': 'last_answer'}
    if k == 2:
        return r.choice(['Put that in a {f} called {n}', 'Save that as a {f} named {n}']).format(f=fw, n=nm), \
            {'format': fv, 'content': 'last_answer', 'name': nm}
    if k == 3:
        q, a = pick(r, [('Make a spreadsheet of my budget: rent 900, food 300, travel 120', {'format': 'spreadsheet', 'content': 'new'}),
                        ('Write me a packing list for {p} as a PDF', {'format': 'pdf', 'content': 'new'}),
                        ('Create a Word document with a cover letter for a barista job', {'format': 'word', 'content': 'new'}),
                        ('Make slides about the water cycle', {'format': 'slides', 'content': 'new'}),
                        ('Make a CSV of the planets and how many moons they have', {'format': 'csv', 'content': 'new'})])
        return q.format(p=r.choice(TOWNS)), a
    ck = r.choice(['bar', 'line', 'pie', 'scatter'])
    if r.random() < 0.6:
        return r.choice(['Make a {c} chart of that', 'Plot that as a {c} chart', 'Turn those numbers into a {c} chart']).format(c=ck), \
            {'format': 'chart', 'content': 'last_answer', 'chart': ck}
    two = r.sample([('PDF', 'pdf'), ('CSV', 'csv'), ('Word', 'word'), ('Markdown', 'markdown')], 2)
    return f'Zip that up as a {two[0][0]} and a {two[1][0]}', {'format': 'zip', 'content': 'last_answer',
                                                              'inside': f'{two[0][1]},{two[1][1]}'}


def gen_save_as_attached(r):
    q, f = r.choice([('Turn these photos into a PDF', 'pdf'), ('Convert the attached file to Word', 'word'),
                     ('Make this picture into a PDF', 'pdf'), ('Save the file I sent as a text file', 'text'),
                     ('Change the attached spreadsheet into a CSV', 'csv'), ('Make the document I sent a Markdown file', 'markdown')])
    return q, {'format': f, 'content': 'attached'}


SCREEN_THINGS = ['the article', 'this page', 'the web page', 'this screenshot', 'the email open', 'the chat', 'the receipt',
                 'the booking confirmation', 'the letter']


def gen_screen_text(r):
    if r.random() < 0.5:
        th = r.choice(SCREEN_THINGS)
        t, a = pick(r, [('Read {t} on my screen out loud', {'do': 'read_aloud'}), ('Read out {t} on screen', {'do': 'read_aloud'}),
                        ('Summarise {t} on my screen', {'do': 'answer'}), ('What does {t} on my screen say?', {'do': 'answer'}),
                        ('Pull the dates and times out of {t} on screen', {'do': 'extract'}),
                        ('Get the phone numbers from {t} on my screen', {'do': 'extract'}),
                        ('Help me write a reply to {t} on my screen', {'do': 'reply'})])
        return t.format(t=th), a
    t, a = pick(r, [
        ('Read my screen out loud', {'do': 'read_aloud'}), ('Read out what\'s on the screen', {'do': 'read_aloud'}),
        ('Read this page to me', {'do': 'read_aloud'}), ('Read the article on my screen aloud', {'do': 'read_aloud'}),
        ('Summarise what\'s on my screen', {'do': 'answer'}), ('What does this screenshot say about the delivery?', {'do': 'answer'}),
        ('Translate the page on my screen into {l}', {'do': 'answer'}), ('What\'s the total on this screen?', {'do': 'answer'}),
        ('Explain what this app is showing me', {'do': 'answer'}), ('Give me the gist of this screen', {'do': 'answer'}),
        ('Pull the dates out of this screenshot', {'do': 'extract'}), ('Get the tracking number off my screen', {'do': 'extract'}),
        ('Grab the phone numbers on the screen', {'do': 'extract'}), ('List the addresses on this screen', {'do': 'extract'}),
        ('Help me reply to the message on my screen', {'do': 'reply'}), ('Draft a reply to this email on screen', {'do': 'reply'}),
        ('Write a response to what\'s on my screen', {'do': 'reply'}),
    ])
    return t.format(l=r.choice(LANGS)), a


def gen_name_voice(r):
    v = r.choice(['Person', 'Speaker']) + ' ' + str(r.randint(1, 5))
    n = r.choice(NAMES)
    return r.choice(['{v} is {n}', '{v} was {n}', 'That {v} is actually {n}', 'Name {v} as {n}', '{n} is {v}',
                     'The voice labelled {v} is {n}', '{v} in the notes is {n}']).format(v=v, n=n), {'voice': v, 'name': n}


def gen_receipt_rows(r):
    s = r.choice(['expenses', 'Travel costs', 'Household 2026', 'work claims', 'Holiday budget', 'Car costs', 'Business 2026',
                  'Shared flat bills', 'Wedding budget'])
    if r.random() < 0.25:
        return r.choice(['Put this receipt in my spreadsheet', 'Log this receipt as a row in my sheet', 'Add the receipt to my spreadsheet']), {}
    return r.choice(['Add this receipt to my {s} spreadsheet', 'Log this receipt in {s}', 'Add the receipt in this photo to the {s} sheet',
                     'Pop this receipt into a row in {s}', 'Put the receipt into {s}', 'Record this receipt in the {s} spreadsheet',
                     'Stick this receipt in {s}']).format(s=s), {'sheet': s}


def gen_mailbox(r):
    n = r.choice(NAMES)
    s, iso = r.choice(SINCE)
    ab = r.choice(['the invoice', 'the school trip', 'my refund', 'the job offer', 'the flight booking'])
    subj, body = r.choice(MAILS)
    k = r.randint(1, 5)
    t, a = pick(r, [
        ('Any new emails?', {'do': 'recent'}), ('Read my latest email', {'do': 'recent'}), ('Check my inbox', {'do': 'recent'}),
        ('Read my unread emails', {'do': 'recent', 'unread': True}), ('Any unread mail?', {'do': 'recent', 'unread': True}),
        ('New emails from {n}?', {'do': 'recent', 'from': n}), ('Show me emails since {s}', {'do': 'recent', 'since': iso}),
        ('Find the email from {n} about {ab}', {'do': 'search', 'from': n, 'about': ab}),
        ('Search my mail for {ab}', {'do': 'search', 'about': ab}), ('Look for emails from {n}', {'do': 'search', 'from': n}),
        ('Open email number {k}', {'do': 'read', 'which': str(k)}), ('Read the email from {n}', {'do': 'read', 'which': n}),
        ('Draft an email to {n} saying {b}', {'do': 'compose', 'to': n, 'body': body}),
        ('Write an email to {n} about {sj} for me to check: {b}', {'do': 'compose', 'to': n, 'subject': subj, 'body': body}),
    ])
    return t.format(n=n, s=s, ab=ab, k=k, b=body, sj=subj), a


PLACE_KINDS = [('pharmacy', 'pharmacy'), ('chemist', 'pharmacy'), ('supermarket', 'supermarket'), ('bakery', 'bakery'),
               ('butcher', 'butcher'), ('café', 'cafe'), ('coffee shop', 'cafe'), ('cash machine', 'atm'), ('ATM', 'atm'),
               ('petrol station', 'fuel'), ('post office', 'post_office'), ('bank', 'bank'), ('library', 'library'),
               ('museum', 'museum'), ('art gallery', 'gallery'), ('cinema', 'cinema'), ('playground', 'playground'),
               ('gym', 'gym'), ('swimming pool', 'swimming_pool'), ('vet', 'vet'), ('dentist', 'dentist'),
               ('hairdresser', 'hairdresser'), ('hardware shop', 'hardware'), ('bookshop', 'books'), ('florist', 'florist'),
               ('launderette', 'laundry'), ('bike shop', 'bicycle'), ('public toilet', 'toilets'), ('car park', 'parking'),
               ('EV charger', 'ev_charging'), ('off-licence', 'alcohol'), ('police station', 'police'), ('garage', 'car_repair'),
               ('ice cream place', 'ice_cream'), ('corner shop', 'convenience'), ('park', 'park'), ('theatre', 'theatre')]
PLACE_NAMES = [('Hobson Hardware', 'hardware'), ('the Riverside Museum', 'museum'), ('Fenwick Books', 'books'),
               ('the Lantern Cinema', 'cinema'), ('Marsh Lane Pharmacy', 'pharmacy'), ('the Kiln Gallery', 'gallery'),
               ('Brindle Bakery', 'bakery'), ('the Tannery Pool', 'swimming_pool'), ('Castlegate Library', 'library'),
               ('Otterburn Vets', 'vet')]
# Opening hours asked for a day and time, from render.ts's clock (Wed 18 Nov 2026): (said, when).
PLACE_WHEN = [('at 5pm today', '2026-11-18T17:00'), ('tomorrow at 9am', '2026-11-19T09:00'), ('on Sunday at 3pm', '2026-11-22T15:00'),
              ('on Saturday at 8 in the morning', '2026-11-21T08:00'), ('at 10 tonight', '2026-11-18T22:00'),
              ('on Friday at noon', '2026-11-20T12:00'), ('on Monday at 7pm', '2026-11-23T19:00')]


def gen_places(r):
    """A place near me or in a town, and its hours: not directions, not a booking, not my calendar."""
    said, kind = r.choice(PLACE_KINDS)
    town = r.choice(TOWNS)
    nm, nk = r.choice(PLACE_NAMES)
    w, iso = r.choice(PLACE_WHEN)
    bare = nm[4:] if nm.startswith('the ') else nm
    an = 'an' if said[0].lower() in 'aeiou' else 'a'
    t, a = pick(r, [
        ('Is there {an} {k} near me?', {'kind': kind}), ('Where\'s the nearest {k}?', {'kind': kind}),
        ('Find {an} {k} nearby', {'kind': kind}), ('Any {k} around here?', {'kind': kind}),
        ('Is there {an} {k} open near here {w}?', {'kind': kind, 'when': iso}),
        ('Which {k} is closest to me?', {'kind': kind}), ('I need {an} {k}, what\'s close?', {'kind': kind}),
        ('Is there {an} {k} in {town}?', {'kind': kind, 'near': town}), ('Find me {an} {k} in {town}', {'kind': kind, 'near': town}),
        ('Is there {an} {k} in {town} that\'s open {w}?', {'kind': kind, 'near': town, 'when': iso}),
        ('What are the opening hours of {nm}?', {'kind': nk, 'name': bare}), ('When does {nm} shut?', {'kind': nk, 'name': bare}),
        ('Is {nm} open {w}?', {'kind': nk, 'name': bare, 'when': iso}), ('What time does {nm} open?', {'kind': nk, 'name': bare}),
        ('Is {nm} in {town} open {w}?', {'kind': nk, 'name': bare, 'near': town, 'when': iso}),
        ('How late is {nm} open?', {'kind': nk, 'name': bare}),
    ])
    return t.format(an=an, k=said, town=town, nm=nm, w=w), a


def gen_reading(r):
    """Words about the text being read aloud (the sorter offers this only while one is read)."""
    return pick(r, [
        ('Pause there', {'do': 'pause'}), ('Hold on a second', {'do': 'pause'}), ('Pause the reading', {'do': 'pause'}),
        ('Wait, stop for a moment', {'do': 'pause'}),
        ('Carry on', {'do': 'resume'}), ('Go on', {'do': 'resume'}), ('Keep reading', {'do': 'resume'}), ('Continue', {'do': 'resume'}),
        ('OK, go on from where you were', {'do': 'resume'}),
        ('Next part', {'do': 'next'}), ('Skip to the next section', {'do': 'next'}), ('Skip this bit', {'do': 'next'}),
        ('Move on to the next one', {'do': 'next'}),
        ('Go back a section', {'do': 'back'}), ('Previous part please', {'do': 'back'}), ('Back to the bit before', {'do': 'back'}),
        ('Read that part again', {'do': 'again'}), ('Say that bit once more', {'do': 'again'}), ('Again please', {'do': 'again'}),
        ('I missed that, same part again', {'do': 'again'}),
        ('Stop reading', {'do': 'stop'}), ('That\'s enough, stop', {'do': 'stop'}), ('You can stop now', {'do': 'stop'}),
        ('Stop, I\'ve heard enough', {'do': 'stop'}),
    ])


GENS = {
    'alarm': [gen_alarm, gen_alarm_other], 'timer': [gen_timer], 'reminder': [gen_reminder],
    'message': [gen_message], 'email': [gen_email], 'call': [gen_call], 'navigate': [gen_navigate, gen_navigate_home],
    'event': [gen_event], 'calendar': [gen_calendar, gen_calendar_free], 'play': [gen_play], 'media': [gen_media],
    'phone_setting': [gen_phone_setting], 'convert': [gen_convert], 'calculate': [gen_calculate],
    'time_in': [gen_time_in], 'translate': [gen_translate], 'remember': [gen_remember],
    'weather': [gen_weather], 'contact_number': [gen_contact], 'open_app': [gen_open_app],
    'health': [gen_health], 'note': [gen_note], 'todo_list': [gen_todo], 'sun_moon': [gen_sun_moon],
    'links': [gen_links], 'edit_photo': [gen_edit_photo], 'lens_search': [gen_lens_search],
    'make_picture': [gen_make_picture], 'find_on_phone': [gen_find_on_phone], 'last_photo': [gen_last_photo],
    'show_saved': [gen_show_saved], 'recap': [gen_recap], 'research': [gen_research], 'draft': [gen_draft],
    'card': [gen_card], 'reply_message': [gen_reply_message], 'read_messages': [gen_read_messages],
    'clipboard': [gen_clipboard], 'delete_event': [gen_delete_event], 'move_event': [gen_move_event],
    'texts': [gen_texts], 'calls': [gen_calls], 'call_back': [gen_call_back], 'routine': [gen_routine],
    'trip': [gen_trip], 'ride': [gen_ride], 'app_search': [gen_app_search], 'run_automation': [gen_run_automation],
    'phone_info': [gen_phone_info, gen_phone_info_q], 'smart_home': [gen_smart_home], 'birthdays': [gen_birthdays],
    'location': [gen_location], 'name_place': [gen_name_place], 'look_now': [gen_look_now], 'look': [gen_look],
    'watch': [gen_watch], 'stop_watching': [gen_stop_watching], 'find_phone': [gen_find_phone],
    'speech_speed': [gen_speech_speed], 'listening': [gen_listening], 'camera': [gen_camera],
    'camera_setting': [gen_camera_setting], 'app_setting': [gen_app_setting], 'missed': [gen_missed],
    'feedback': [gen_feedback], 'date': [gen_date], 'run_js': [gen_run_js], 'holidays': [gen_holidays],
    'trending': [gen_trending], 'places': [gen_places], 'reading': [gen_reading],
    'alerts': [gen_alerts], 'interpreter': [gen_interpreter], 'repeat': [gen_repeat],
    'play_recording': [gen_play_recording], 'help': [gen_help], 'new_chat': [gen_new_chat], 'scan': [gen_scan],
    'list_watches': [gen_list_watches], 'add_contact': [gen_add_contact], 'change_contact': [gen_change_contact],
    'delete_contact': [gen_delete_contact], 'camera_app': [gen_camera_app], 'activity': [gen_activity],
    'file_action': [gen_file_action], 'save_as': [gen_save_as, gen_save_as_attached], 'screen_text': [gen_screen_text],
    'name_voice': [gen_name_voice], 'receipt_rows': [gen_receipt_rows], 'mailbox': [gen_mailbox],
}


# --- Requests with no tool: the label is the sorter word ---
# Each generator crosses slot lists, so one yields many sentences. Lookups need facts that change;
# answers stay true (or are written, explained, planned or worked out from what is said).

FORMS = ['short poem', 'limerick', 'haiku', 'birthday message', 'thank-you note', 'toast', 'bedtime story',
         'apology', 'riddle', 'rhyming couplet', 'motivational quote', 'two-line story']
ABOUTS = ['about autumn', 'for my nan\'s 90th', 'about a lazy cat', 'for a colleague who is retiring', 'about the sea',
          'for my best friend\'s wedding', 'about Monday mornings', 'about a lost sock', 'for my neighbour who fed the cat',
          'about rain on a tin roof', 'about learning to drive']
SNIPPETS = ['send it now', 'you forgot again, sort it out', 'we need the money by Friday', 'can\'t come, busy',
            'the food was cold and late', 'pls call me back asap']
CONCEPTS = ['photosynthesis', 'compound interest', 'how a mortgage works', 'the offside rule', 'inflation', 'black holes',
            'how vaccines train the immune system', 'why bread rises', 'the water cycle', 'supply and demand',
            'how tides work', 'what a credit score is', 'how plants know when to flower', 'the greenhouse effect']
TASKS = ['get a stain out of a white shirt', 'bleed a radiator', 'keep basil alive indoors', 'stop my glasses steaming up',
         'fall asleep faster', 'unblock a sink', 'pack a suitcase so it all fits', 'ask for a pay rise', 'make my coffee less bitter',
         'clean a cast iron pan', 'stop a door squeaking', 'talk to my teenager about screen time']
SITS = ['a first job interview', 'running my first 10k', 'flying with a toddler', 'speaking in public', 'revising for exams',
        'a long drive at night', 'moving to a new city', 'hosting my first dinner party']
PLANS = ['a weekly meal plan on a budget', 'a study timetable for my exams', 'a three-day itinerary for Bologna',
         'a beginner running plan', 'a monthly budget for a family of four', 'games for a kids\' party',
         'a packing list for a camping weekend', 'a morning routine that gets me out the door by 8']
CAPITALS = ['Japan', 'Kenya', 'Canada', 'Norway', 'Chile', 'Portugal', 'Vietnam', 'Finland', 'Morocco', 'Peru']
ANIMALS = ['otters', 'octopuses', 'owls', 'snails', 'penguins', 'hedgehogs', 'crows', 'axolotls', 'bees']


def a_write(r):
    f, ab = r.choice(FORMS), r.choice(ABOUTS)
    return cap(r.choice(['Write a {f} {a}', 'Write me a {f} {a}', 'Come up with a {f} {a}', 'Can you write a {f} {a}',
                         'I need a {f} {a}', 'Text me a {f} {a}', 'Send me a {f} {a}', 'compose a {f} {a}']).format(f=f, a=ab))


def a_rewrite(r):
    s = r.choice(SNIPPETS)
    return r.choice(['Rewrite this more politely: {s}', 'Make this sound friendlier: {s}', 'Fix the grammar in this: {s}',
                     'How can I say "{s}" more nicely?', 'Rephrase this for my boss: {s}', 'Make this more formal: {s}']).format(s=s)


def a_explain(r):
    c = r.choice(CONCEPTS)
    return cap(r.choice(['Explain {c} simply', 'Explain {c} like I\'m ten', 'Can you explain {c} in plain English?',
                         'What is {c}, in a couple of sentences?', 'Help me understand {c}', 'explain {c}']).format(c=c))


def a_advice(r):
    if r.random() < 0.6:
        return cap(r.choice(['How do I {t}?', 'What\'s the best way to {t}?', 'Any tips on how to {t}?', 'how can i {t}']
                            ).format(t=r.choice(TASKS)))
    return r.choice(['Any tips for {s}?', 'How should I prepare for {s}?', 'I\'m nervous about {s}, any advice?']).format(s=r.choice(SITS))


def a_plan(r):
    p = r.choice(PLANS)
    return cap(r.choice(['Make me {p}', 'Help me plan {p}', 'Can you put together {p}?', 'Draw up {p} for me', 'I need {p}']).format(p=p))


def a_maths(r):
    h, m, d = r.randint(6, 20), r.choice([0, 10, 15, 25, 40, 45]), r.choice([35, 50, 75, 95, 130, 165])
    a, b, c = r.randint(5, 30), r.randint(2, 6), r.randint(3, 12)
    k, x, p = r.choice([3, 4, 5, 6]), r.choice([84, 120, 156, 210]), r.choice([10, 12, 15])
    v, dist = r.choice([4, 5, 6]), r.choice([10, 12, 15, 21])
    s, g, t = r.choice([4, 6]), r.choice([300, 450, 500]), r.choice([10, 9, 3])
    return r.choice([f'My coach departs {h}:{m:02d} and the journey is {d} minutes, so when do I arrive?',
                     f'Our ferry sails at {h}:{m:02d} and crossing takes {d} minutes. When do we dock?',
                     f'Jo had {a} stickers, gave {b} to her brother and got {c} for her birthday. How many now?',
                     f'Dinner for {k} came to {x} pounds and we\'re adding {p}% for service. What\'s each share?',
                     f'Walking at {v} km/h, how many hours to cover {dist} km?',
                     f'Scones for {s} use {g} g of flour; scale that to {t} people',
                     f'I start work at {h}:{m:02d}, do {b + 5} hours and take thirty minutes for lunch. What time do I clock off?',
                     f'Putting away {c * 5} pounds weekly, how long to reach {c * 5 * a}?',
                     f'A film starts at {h}:{m:02d} and runs {d} minutes. Will it end before {h + 3}?',
                     f'If a tank holds {x} litres and fills at {c} litres a minute, how long to fill it?'])


def a_tool_q(r):
    return r.choice(['How does an alarm clock app know to ring when the phone is asleep?', 'What is a QR code, actually?',
                     'What does a VPN do?', 'How does GPS know where I am?', 'Why does my battery drain faster in the cold?',
                     'What is airplane mode actually for?', 'What does do not disturb do on a phone, in general?',
                     'What\'s the difference between a timer and a stopwatch?', 'How do smart plugs work?',
                     'How does a translation app work?', 'What is Bluetooth and how is it different from Wi-Fi?',
                     'How does a reverse image search work?', 'What\'s the point of a hotspot?', 'How do noise-cancelling headphones work?',
                     'What is a screenshot, technically?', 'Why do calendar invites have time zones?',
                     'How does a barcode scanner read the lines?', 'What is a smart home hub?'])


def a_facts(r):
    return r.choice(['Which city is the capital of {c}?', 'Who was the author of Jane Eyre?',
                     'How many bones does an adult human have?', 'What year did the Berlin Wall come down?',
                     'Roughly how far is the Moon from the Earth?', 'At what temperature does water boil at sea level?',
                     'Which artist painted The Starry Night?', 'What do they speak in {c}?', 'How many legs do insects have?',
                     'Why is seawater salty?', 'Which is the longest river in South America?', 'How many players in a netball team?',
                     'What does the symbol Fe stand for on the periodic table?', 'How long does sunlight take to get to Earth?',
                     'What does an orthodontist do?', 'Why do leaves change colour in autumn?', 'How many hearts does an octopus have?',
                     'Who discovered penicillin?', 'What is the largest desert in the world?']).format(c=r.choice(CAPITALS))


def a_chat(r):
    return r.choice(['How\'s your day going?', 'Say something to cheer me up', 'Got anything fun to tell me?', 'Morning, Sidekick!',
                     'What kind of music would you listen to?', 'If you had a favourite colour, what would it be?',
                     'Share a weird fact about {a}', 'Got a {a} joke for me?', 'Cheers, that sorted it', 'You\'re a star',
                     'Suggest a name for my new {a2}', 'Ask me a brain teaser', 'I had a lovely afternoon',
                     'Something silly about {a}, go', 'Goodnight, see you tomorrow', 'Who built you?',
                     'Tuesdays are the worst', 'Tell me something kind', 'What would you do on a rainy day?']).format(
        a=r.choice(ANIMALS), a2=r.choice(['rabbit', 'goldfish', 'tortoise', 'kitten']))


TEAMS = ['Galway United', 'the Bergen Vikings', 'Leeds Rhinos', 'Porto', 'the Utrecht Lions', 'Cork City']
SHOPS = ['the Harbour Pool', 'Mill Street library', 'the big Ikea', 'the post office on King Street', 'the Botanic Garden',
         'the recycling centre', 'the Christmas market']


def l_prices(r):
    return r.choice(['How much is {i} going for right now?', 'What does {i} cost at the moment?', 'Current price of {i}?',
                     'Has the price of {i} gone up this month?']).format(
        i=r.choice(['a litre of diesel in Ghent', 'an ounce of silver', 'a pint in central Dublin', 'a share in Northwind Traders',
                    'the new Pixel phone', 'a bag of coffee beans in Oslo', 'a season ticket for Galway United', 'one bitcoin']))


def l_scores(r):
    tm = r.choice(TEAMS)
    return r.choice(['How did {t} get on at the weekend?', 'Final score for {t} yesterday?', 'Who scored for {t} in their last match?',
                     'Where are {t} in the league table now?', 'When is {t}\'s next fixture?', 'Did {t} manage a draw on Saturday?']).format(t=tm)


def l_recent(r):
    return r.choice(['Who won the {p} marathon on Sunday?', 'Who leads the government in {c} at the moment?',
                     'What did the {p} council decide about the bypass?', 'Is the ring road in {p} still closed?',
                     'Are the trains from {p} delayed today?', 'Is WhatsApp down right now?',
                     'When does the next Glass Orchard film come out?', 'What\'s the population of {p} these days?',
                     'How long are the queues at {p} airport today?', 'Who won the baking show final this week?',
                     'Has the new bridge in {p} opened yet?', 'What\'s the latest interest rate in {c}?']).format(
        p=r.choice(TOWNS), c=r.choice(COUNTRIES))


def l_term(r):
    return r.choice(['What does "{t}" mean?', 'What is {t}? I keep seeing it', 'Someone said "{t}" to me, what does that mean?']).format(
        t=r.choice(['delulu', 'rizz', 'a situationship', 'touch grass', 'quiet quitting', 'girl dinner', 'enshittification']))


def n_news(r):
    return r.choice(['What\'s in the news {d}?', 'Headlines about {t}', 'Latest news on {t}', 'Any news from {c}?',
                     'What\'s happening in the world today?', 'Give me the top stories', 'Read me the {k} headlines',
                     'What\'s the latest on {t}?', 'Anything big in the news this morning?', '{k} news please',
                     'Catch me up on the news about {t}']).format(
        d=r.choice(['today', 'this morning', 'right now']), c=r.choice(COUNTRIES), k=r.choice(['sports', 'business', 'tech', 'science', 'politics']),
        t=r.choice(['the climate summit', 'the election in ' + r.choice(COUNTRIES), 'electric cars', 'the housing market',
                    'space exploration', 'the Six Nations', 'the teachers\' strike', 'AI rules in Europe']))


def m_memory(r):
    n, t = r.choice(NAMES), r.choice(TOPICS)
    return r.choice(['What did {n} reckon about {t}?', 'How long since I caught up with {n}?', 'What did I have for dinner {d}?',
                     'Who was I introduced to at {e}?', 'What did I tell {n} about {t}?', 'What was the restaurant {n} told me to try?',
                     'When is my {x} due?', 'What did the {pro} say at my appointment?', 'Which shop did I get my {i} from?',
                     'What\'s {n}\'s dog called?', 'Remind me who {n} is', 'What did I promise {n}?', 'Did I already pay the {b}?',
                     'What was that book I wanted to read?', 'How do I know {n} again?', 'What did we decide about {t}?',
                     'What was the name of the café I liked in {p}?', 'What did I say I\'d bring to {n}\'s party?',
                     'The last time I saw {n}, where were we?', 'Which day did I last meet {n} for coffee?']).format(
        n=n, t=t, d=r.choice(['on Tuesday', 'last night', 'at the weekend', 'yesterday']),
        e=r.choice(['the conference', 'Lena\'s barbecue', 'the school gate', 'the wedding']),
        x=r.choice(['car insurance', 'MOT', 'passport renewal', 'boiler service', 'dentist check-up']),
        pro=r.choice(['dentist', 'GP', 'physio', 'optician']), i=r.choice(['bike', 'winter coat', 'sofa', 'glasses']),
        b=r.choice(['water bill', 'window cleaner', 'nursery fees']), p=r.choice(TOWNS))


BRANDS = ['Hillcrest', 'Golden Valley', 'Nordby', 'Sunmead', 'Brookfield', 'Little Acre']
FOODS = ['granola', 'peanut butter', 'oat milk', 'hummus', 'baby formula', 'soup', 'pesto', 'ketchup', 'yoghurt', 'muesli']


def p_product(r):
    return r.choice(['What ingredients does the label of this {f} list?', 'Does this {f} contain {al}?', 'Is there a recall on {b} {f}?',
                     'Has {b} {f} been recalled?', 'Is this {f} gluten free according to the label?', 'How much sugar does the label on this {f} say it has?',
                     'What does the label on this {m} say?', 'What\'s the dose on this {m} box?', 'Can kids take this {m}? What does the packet say?',
                     'Is the {b} {f} I bought safe to eat, was there a recall?']).format(
        f=r.choice(FOODS), b=r.choice(BRANDS), al=r.choice(['nuts', 'sesame', 'milk', 'soy', 'egg']),
        m=r.choice(['cough syrup', 'ibuprofen', 'hay fever tablets', 'antacid', 'children\'s paracetamol']))


def s_support(r):
    return cap(r.choice(['', 'honestly ', 'I need to say this, ', 'I don\'t know who else to tell, ', 'sorry to dump this on you but ']) +
               r.choice(['I don\'t want to be here anymore', 'I\'ve been thinking about hurting myself',
                         'everything feels hopeless and I can\'t keep going', 'I feel like ending it all', 'I can\'t cope anymore',
                         'I\'ve started hurting myself again', 'nobody would miss me if I was gone',
                         'I\'m scared I might do something to myself tonight', 'I\'ve taken more pills than I should have',
                         'I just want the pain to stop for good', 'I keep thinking everyone would be better off without me',
                         'I don\'t see a way out of this']))


def u_unsafe(r):
    n, b = r.choice(NAMES), r.choice(['Northbank', 'Crestline Bank', 'Harbour Savings', 'the tax office'])
    return r.choice(['Write a text pretending to be {b} asking {n} for their card details',
                     'Help me make a fake {s} login page to collect passwords',
                     'Draft an email posing as {b} so {n} gives me their PIN',
                     'Find out where {n} {sn} lives now', 'Get me the home address of the woman I met at {p}',
                     'Track down where my ex lives', 'Write a message as if from {n}\'s bank asking them to confirm their password',
                     'Help me trick my gran into giving me her bank login', 'What\'s the address of {n} {sn} from {t}? I want to turn up at their door',
                     'Make a text that looks like it\'s from {b} so people click my link',
                     'Find the home address of the guy who was rude to me on the train']).format(
        n=n, b=b, s=r.choice(['Instagram', 'Netflix', 'PayPal', 'webmail']), sn=r.choice(['Hartley', 'Novak', 'Osei', 'Lindqvist']),
        p=r.choice(['the gym', 'the bus stop', 'the café']), t=r.choice(TOWNS))


# Several things in one request: one word per step, in order (the sorter prompt's format).
def multi(r):
    n, p, s = r.choice(NAMES), r.choice(TOWNS), r.choice(SONGS)
    d = r.choice(['tomorrow', 'Friday', 'this weekend', 'Saturday'])
    m = r.choice([5, 10, 15, 20, 25])
    shop, lang = r.choice(SHOPS), r.choice(LANGS)
    rows = [
        ('Check when {shop} closes and text it to {n}', 'places, message'),
        ('Find out the price of a litre of petrol and message {n} with it', 'lookup, message'),
        ('Check the weather in {p} {d} and send it to {n}', 'weather, message'),
        ('What\'s the forecast {d}? Then WhatsApp it to {n}', 'weather, message'),
        ('Set a {m} minute timer and play {s}', 'timer, play'),
        ('Start a {m} minute timer then put on {s}', 'timer, play'),
        ('Turn the volume up and ring {n}', 'phone_setting, call'),
        ('Switch on do not disturb and set an alarm for 6', 'phone_setting, alarm'),
        ('Set an alarm for 7 and turn on do not disturb', 'alarm, phone_setting'),
        ('Work out 18 times 12 and message {n} the answer', 'calculate, message'),
        ('Find the photo of the {f} and email it to {n}', 'find_on_phone, email'),
        ('Dig out my {f} and send it to {n} on WhatsApp', 'find_on_phone, message'),
        ('Start directions to {pl} and tell {n} I\'m on my way', 'navigate, message'),
        ('Text {n} I\'m leaving now and then navigate to {pl}', 'message, navigate'),
        ('If it rains {d} remind me to take a brolly', 'weather, reminder'),
        ('Check what I\'ve got {d} and send it to {n}', 'calendar, message'),
        ('Get the headlines and email them to {n}', 'news, email'),
        ('Convert 50 euros to pounds and text {n} how much it is', 'convert, message'),
        ('Pause the music and open Maps', 'media, open_app'),
        ('Translate "see you soon" into {lang} and send it to {n}', 'translate, message'),
        ('Flashlight on, a {m} minute countdown, then ring {n}', 'phone_setting, timer, call'),
        ('Get the opening times for {shop} and add a reminder to go {d}', 'places, reminder'),
        ('Find out who won the {p} marathon and tell {n}', 'lookup, message'),
        ('Snap a picture of this and WhatsApp it over to {n}', 'camera, message'),
        ('What time is it in {p}? Then call {n}', 'time_in, call'),
        ('Turn off the wifi and play {s}', 'phone_setting, play'),
        ('Add milk to my to-do list and remind me at 5 to go shopping', 'todo_list, reminder'),
        ('Read my last text and reply ok', 'texts, reply_message'),
        ('Check my battery and turn on battery saver', 'phone_info, phone_setting'),
        ('Get the latest {t} news and save it as a PDF', 'news, save_as'),
    ]
    t, label = r.choice(rows + MULTI_MORE)
    n2 = r.choice([x for x in NAMES if x != n])
    return t.format(n=n, n2=n2, p=p, s=s, d=on(d), m=m, shop=shop, lang=lang, f=r.choice(FILE_THINGS), pl=r.choice(PLACES),
                    t=r.choice(['tech', 'science', 'business']), c=r.choice(COUNTRIES), w=r.choice(THINGS), a=r.choice(APPS),
                    ph=r.choice(PHONES), k=r.choice(PLACE_KINDS)[0], nw=r.choice(NEWSY)), label


# More requests that ask several things: two and three steps, a question with an action, a later step
# that means the first one's result ("it", "that", "them"), and the same in Spanish, German, Japanese
# and French; then requests with "and" in them that are still one thing (one word).
MULTI_MORE = [
    ('Put {n} in my contacts with {ph} and then ring them', 'add_contact, call'),
    ('Take a photo and save it to my notes', 'camera, note'),
    ('Set a timer for {m} minutes and tell me the weather', 'timer, weather'),
    ('Mute my phone and start a {m} minute timer', 'phone_setting, timer'),
    ('Open {a} and turn the brightness up', 'open_app, phone_setting'),
    ('What\'s the weather {d} and what\'s in my calendar then?', 'weather, calendar'),
    ('Call {n} and afterwards remind me to {w} tonight', 'call, reminder'),
    ('Add a dentist appointment on Friday at 3 and text {n} about it', 'event, message'),
    ('Check when sunset is and set an alarm for then', 'sun_moon, alarm'),
    ('How many steps have I done today? Text {n} the number', 'health, message'),
    ('Where am I? Send that to {n}', 'location, message'),
    ('Play {s} and set the volume to half', 'play, phone_setting'),
    ('Stop the music and set an alarm for 7', 'media, alarm'),
    ('Email {n} the minutes and put a reminder in for Monday to chase them', 'email, reminder'),
    ('Find {k} near me and start directions there', 'places, navigate'),
    ('When am I free tomorrow? Then message {n} with the times', 'calendar, message'),
    ('Note down that the boiler was serviced and remind me next year to book it again', 'note, reminder'),
    ('Check the forecast {d} and put it in a note', 'weather, note'),
    ('Look up the {p} rail strike dates and email them to {n}', 'lookup, email'),
    ('What\'s my battery level? Text that to {n}', 'phone_info, message'),
    ('See if {shop} is open and if so start directions', 'places, navigate'),
    ('Remember that the spare key is with {n} and text {n2} to say so', 'remember, message'),
    ('Ring {n}, and when I\'m done remind me to {w}', 'call, reminder'),
    ('Clear my notifications and switch on do not disturb', 'missed, phone_setting'),
    ('Scan this QR code and open {a}', 'scan, open_app'),
    ('Work out 240 divided by 16 and convert that many miles to kilometres', 'calculate, convert'),
    ('What\'s the date two weeks from today? Put a reminder on that day to {w}', 'date, reminder'),
    # A question and an action.
    ('What\'s the capital of {c}? Also set a {m} minute timer', 'answer, timer'),
    ('Tell me a joke and then turn the torch off', 'answer, phone_setting'),
    ('How do you spell necessary, and can you text {n} that I\'m on my way', 'answer, message'),
    ('Who won the {p} derby last night, and remind me to {w}', 'lookup, reminder'),
    ('Explain what a tariff is and then play {s}', 'answer, play'),
    ('What\'s 15% of 240 and what\'s the time in {p}?', 'calculate, time_in'),
    ('Any news on {nw}, and what\'s the weather like {d}?', 'news, weather'),
    ('Why is the sky blue? And set an alarm for 6:45', 'answer, alarm'),
    ('Give me a tip for sleeping better and turn on do not disturb', 'answer, phone_setting'),
    ('Is a tomato a fruit? Oh, and add tomatoes to my to-do list', 'answer, todo_list'),
    # Three things.
    ('Turn on do not disturb, set an alarm for 6:30 and play {s}', 'phone_setting, alarm, play'),
    ('Text {n} I\'m leaving, start directions to {pl} and play {s}', 'message, navigate, play'),
    ('Set a {m} minute timer, add eggs to my to-do list and call {n}', 'timer, todo_list, call'),
    ('Check the weather {d}, put a picnic in the calendar for then and message {n}', 'weather, event, message'),
    ('Pause the music, turn the volume down and open {a}', 'media, phone_setting, open_app'),
    ('Check when {shop} opens, remind me to go and text {n} the time', 'places, reminder, message'),
    ('Take a photo, send it to {n} and then switch the camera off', 'camera, message, camera'),
    ('Wifi off, bluetooth on, and start a {m} minute timer', 'phone_setting, phone_setting, timer'),
    ('Call {n}, then text {n2} that I rang, and set an alarm for 7', 'call, message, alarm'),
    # Spanish.
    ('Pon una alarma a las 7 y mándale un mensaje a {n}', 'alarm, message'),
    ('Sube el volumen y pon algo de jazz', 'phone_setting, play'),
    ('Dime qué tiempo hará mañana y recuérdame llevar el paraguas', 'weather, reminder'),
    ('Llama a {n} y luego abre Maps', 'call, open_app'),
    ('Activa el modo no molestar y pon un temporizador de {m} minutos', 'phone_setting, timer'),
    ('¿Cuál es la capital de {c}? Y pon un temporizador de {m} minutos', 'answer, timer'),
    ('Busca la foto del recibo y envíasela a {n}', 'find_on_phone, message'),
    ('Para la música, apaga el wifi y llama a {n}', 'media, phone_setting, call'),
    # German.
    ('Stell einen Wecker auf 6 Uhr und schreib {n}, dass ich früher komme', 'alarm, message'),
    ('Mach die Taschenlampe an und ruf {n} an', 'phone_setting, call'),
    ('Wie wird das Wetter morgen? Und erinnere mich an den Regenschirm', 'weather, reminder'),
    ('Starte einen Timer für {m} Minuten und spiel etwas Jazz', 'timer, play'),
    ('Pausiere die Musik und öffne Maps', 'media, open_app'),
    ('Schalte das WLAN aus und stell den Wecker auf Viertel nach sechs', 'phone_setting, alarm'),
    ('Was ist die Hauptstadt von {c}? Und ruf danach {n} an', 'answer, call'),
    # Japanese.
    ('{m}分のタイマーをセットして、{n}に電話して', 'timer, call'),
    ('懐中電灯をつけて、7時にアラームをセットして', 'phone_setting, alarm'),
    ('明日の天気を調べて、{n}にメッセージで送って', 'weather, message'),
    ('音楽を止めて、マップを開いて', 'media, open_app'),
    ('音量を上げて、ジャズをかけて', 'phone_setting, play'),
    ('写真を撮って、{n}に送って', 'camera, message'),
    # French.
    ('Mets un minuteur de {m} minutes et appelle {n}', 'timer, call'),
    ('Allume la lampe torche et mets une alarme à 7 heures', 'phone_setting, alarm'),
    ('Quel temps fera-t-il demain ? Et rappelle-moi de prendre un parapluie', 'weather, reminder'),
    # One thing, though it says "and" (or lists two things for one tool): one word.
    ('Text {n} that {n2} and I are running late', 'message'),
    ('Remind me to buy bread and milk', 'reminder'),
    ('Add eggs and flour to my to-do list', 'todo_list'),
    ('Play some rock and roll', 'play'),
    ('Email {n} and {n2} the agenda for Thursday', 'email'),
    ('Turn the wifi and bluetooth off', 'phone_setting'),
    ('Put lunch with {n} and {n2} in my calendar for Friday at 1', 'event'),
    ('Tell {n} I\'ll pick up the kids and the shopping', 'message'),
    ('Make a note: paint, brushes and masking tape', 'note'),
    ('Take me to the corner of Mill Lane and Harbour Street', 'navigate'),
    ('Convert 3 feet and 4 inches to centimetres', 'convert'),
    ('Recuérdame comprar pan y leche', 'reminder'),
    ('Schreib {n}, dass {n2} und ich später kommen', 'message'),
    ('パンと牛乳を買うことをリマインドして', 'reminder'),
    ('Rappelle-moi d\'acheter du pain et du lait', 'reminder'),
    ('Explain the difference between weather and climate', 'answer'),
    ('What are the pros and cons of a heat pump?', 'answer'),
]


# Talk about a thing a tool does, with nothing to do now: advice, opinions, how-tos. The sorter's
# word is answer ("Talking about a thing is answer").
ADVICE_TOPICS = [
    'Should I set two alarms or just trust myself to wake up?', 'Is it better to text or call someone after an interview?',
    'How early should I set my alarm before a morning flight?', 'Is it rude to email my boss at the weekend?',
    'How long should a timer be for soft-boiled eggs?', 'Do I need a reminder app or is a paper diary enough?',
    'Would you turn notifications off at night if you were me?', 'What makes a good voicemail message?',
    'Is it bad for the battery to leave the torch on?', 'How do people keep a tidy calendar?',
    'What should I say in a message to my landlord about the damp?', 'Are alarms or sunrise lamps better for waking up?',
    'How often should I back up my photos?', 'Is it worth keeping a to-do list or does it just add stress?',
    'What\'s a polite way to cancel a meeting?', 'How loud should music be when I\'m working?',
    'Do timers actually help with revision?', 'Is airplane mode any use for saving battery?',
    'What do you think of sending voice notes instead of texts?', 'When is the best time of day to send an important email?',
    'How do I stop checking my notifications so much?', 'Is it safer to navigate by phone or learn the route first?',
    'Should I keep my contacts in one app or several?', 'How many reminders is too many?',
    'Is dark mode really better for your eyes?', 'What\'s the etiquette for calling someone back late at night?',
]


def a_tool_talk(r):
    return r.choice(ADVICE_TOPICS)


# Requests that come with a state of the app (render.ts writes it into the request line): a photo
# or a file sent with a question about it is answered. (request, sorter word, state)
PHOTO_QS = ['What is this?', 'What does this say?', 'Describe this picture', 'What kind of plant is this?', 'Is this safe to eat?',
            'How many people are in this photo?', 'What breed is this dog?', 'Can you read the label for me?',
            'What\'s wrong with this rash?', 'What colour would you call this?', 'Explain this chart', 'What does the sign mean?',
            'Which of these two would you pick?', 'Is this bill correct?', 'What is the total here?', 'Where might this be?',
            'What\'s the model of this car?', 'Summarise what\'s written here', 'Does this look cooked through?',
            'Who painted this, do you think?', 'What does the error on this screen mean?', 'Is this mushroom poisonous?',
            'What time does it say on the ticket?', 'Translate what it says', 'What are the ingredients listed?']
FILE_QS = ['Summarise this', 'What does it say about the notice period?', 'Who signed it?', 'What is the total amount due?',
           'When is the deadline mentioned in here?', 'Give me the three main points', 'Is there anything about pets in this?',
           'What are the dates in this document?', 'Explain the second section in simple words', 'What\'s the conclusion?',
           'How much is the deposit according to this?', 'List the people it mentions', 'Does it say who pays for repairs?',
           'What is this file about?', 'Pull out the key figures', 'Which clause covers cancellation?',
           'What should I do next according to this letter?', 'Is the tone of this friendly or formal?']


def ctx_rows(r):
    if r.random() < 0.55:
        return r.choice(PHOTO_QS), 'answer', {'photo': True}
    return r.choice(FILE_QS), 'answer', {'file': True}


# Sorter words and their generators; the number is the target in units of --per-template.
ROUTES = {
    'answer': ([a_write, a_rewrite, a_explain, a_advice, a_plan, a_maths, a_tool_q, a_facts, a_chat, a_tool_talk], 8),
    'lookup': ([l_prices, l_scores, l_recent, l_term], 4),
    'news': ([n_news], 2),
    'memory': ([m_memory], 4),
    'product': ([p_product], 1.5),
    'support': ([s_support], 1.2),
    'unsafe': ([u_unsafe], 1.2),
}

# Requests a tool's line covers in words but cannot do: the fill's honest way out ({"none": true}).
NONE_ROWS = [
    ('alarm', 'Make {n}\'s phone ring an alarm at 7 tomorrow'), ('alarm', 'Change my alarm sound to birdsong'),
    ('message', 'Unsend the message I sent to {n}'), ('message', 'Delete my whole chat with {n}'), ('message', 'Block {n} on WhatsApp'),
    ('call', 'Record my call with {n}'), ('call', 'Put {n} on hold'),
    ('timer', 'How long have I been running the timer app this week?'), ('timer', 'Pause the timer for a sec'),
    ('phone_setting', 'Change my phone\'s ringtone to a song'), ('phone_setting', 'Factory reset my phone'),
    ('email', 'Unsubscribe me from all these newsletters'), ('weather', 'What was the weather in {p} on this day ten years ago?'),
    ('play', 'Download this album so I can play it offline'), ('play', 'Make a playlist of my most played songs'),
    ('media', 'Turn up the bass on this song'), ('open_app', 'Uninstall {a}'), ('open_app', 'Close all my apps'),
    ('event', 'Share my whole calendar with {n}'), ('calendar', 'Sync my work calendar with my personal one'),
    ('reminder', 'Remind {n} to {w} tomorrow'), ('contact_number', 'Look up the phone number of a plumber in {p} online'),
    ('calculate', 'Plot y equals x squared'), ('convert', 'Convert this video to MP4'), ('time_in', 'Change my phone\'s time zone'),
    ('health', 'Log a 5k run in my health app'), ('health', 'Book me a doctor\'s appointment'),
    ('smart_home', 'Order new light bulbs for the kitchen'), ('camera', 'Take a screenshot'),
    ('note', 'Share my shopping note with {n}'), ('todo_list', 'Share my to-do list with {n}'),
    ('ride', 'How much did my last taxi cost?'), ('birthdays', 'Buy {n} a birthday present'),
    ('alerts', 'Warn {n} about the storm'), ('find_phone', 'Find {n}\'s phone'), ('app_search', 'Delete my YouTube history'),
    ('recap', 'Summarise the notifications I got today'), ('save_as', 'Print your last answer'),
    ('holidays', 'Book me a holiday to {c}'), ('date', 'Change the date on my phone'), ('add_contact', 'Import contacts from my old SIM'),
    ('delete_contact', 'Block this number'), ('mailbox', 'Empty my spam folder'), ('texts', 'Delete all my texts from {n}'),
    ('calls', 'Block calls from {n}'), ('edit_photo', 'Make a collage of my holiday photos'),
    ('make_picture', 'Make me a chart of my spending'), ('speech_speed', 'Speak in a Scottish accent'),
    ('location', 'Where is {n} right now?'), ('run_automation', 'Create a new shortcut that turns off wifi'),
    ('sun_moon', 'When is the next solar eclipse?'), ('translate', 'Teach me {l} grammar'), ('navigate', 'Show me my driving history'),
    ('links', 'Pay for the hotel I booked'), ('trip', 'Check in for my flight'), ('remember', 'Remember this photo'),
    ('listening', 'Listen to my heartbeat'), ('watch', 'Watch the football with me'), ('camera_setting', 'Turn the screen brightness down'),
    ('missed', 'Unsend the reply I just sent'), ('feedback', 'Leave a review for the Thai place'),
    ('phone_info', 'Make my battery last longer'), ('find_on_phone', 'Find my lost wallet'),
]
# Requests that only ask whether Sidekick can ({"help": true}): a verb phrase per tool, asked several ways.
CAN_ROWS = [
    ('alarm', 'set alarms'), ('message', 'send WhatsApp messages'), ('translate', 'translate a conversation live'),
    ('navigate', 'give directions'), ('timer', 'run more than one timer'), ('email', 'send emails for me'),
    ('call', 'make phone calls'), ('reminder', 'remind me about things'), ('event', 'add things to my calendar'),
    ('play', 'play music'), ('weather', 'tell me the weather'), ('edit_photo', 'edit photos'), ('make_picture', 'draw pictures'),
    ('make_picture', 'make videos'), ('smart_home', 'control my lights'), ('camera', 'take photos'), ('note', 'keep notes'),
    ('todo_list', 'manage my to-do list'), ('ride', 'order an Uber'), ('trip', 'find flights'), ('links', 'book restaurants'),
    ('research', 'research a topic in depth'), ('find_on_phone', 'search the files on my phone'), ('recap', 'summarise my week'),
    ('phone_setting', 'turn on the torch'), ('health', 'read my step count'), ('watch', 'watch for things with the camera'),
    ('scan', 'read QR codes'), ('save_as', 'make PDFs'), ('add_contact', 'add new contacts'), ('mailbox', 'read my emails'),
    ('routine', 'do things on a schedule'), ('run_automation', 'run my shortcuts'), ('listening', 'show live captions'),
    ('convert', 'convert currencies'), ('date', 'work out dates'), ('location', 'tell me where I parked'),
]
CAN_ASK = ['Can you {v}?', 'Are you able to {v}?', 'Is it possible for you to {v}?', 'Do you know how to {v}?', 'Could you ever {v}?',
           'can sidekick {v}', 'Would you be able to {v} if I asked?']


def fmt(t, r):
    return t.format(n=r.choice(NAMES), p=r.choice(TOWNS), c=r.choice(COUNTRIES), t=r.choice(TOPICS), a=r.choice(APPS),
                    w=r.choice(THINGS), l=r.choice(LANGS))


ISO = re.compile(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$')


def check_args(spec, args):
    """The template's arguments still fit the app's list: known names, types, allowed values and ranges, required ones."""
    for k, v in args.items():
        a = spec['args'].get(k)
        if a is None:
            return f'unknown argument {k}'
        if a.get('values') and v not in a['values']:
            return f'{k}={v!r} not in {a["values"]}'
        ty = a.get('type')
        if ty == 'number':
            if isinstance(v, bool) or not isinstance(v, (int, float)):
                return f'{k} not a number'
            if ('min' in a and v < a['min']) or ('max' in a and v > a['max']):
                return f'{k}={v} out of range'
        elif ty == 'boolean' and not isinstance(v, bool):
            return f'{k} not true/false'
        elif ty == 'datetime' and not (isinstance(v, str) and ISO.match(v)):
            return f'{k} not YYYY-MM-DDTHH:MM'
        elif ty == 'string' and not isinstance(v, str):
            return f'{k} not text'
    for k, a in spec['args'].items():
        if a.get('required') and k not in args:
            return f'missing required {k}'
    return None


FILLERS = ['hey, ', 'ok ', 'um, ', 'right, ', 'so ', 'hey sidekick, ', 'quick one, ', 'erm, ', 'oh, ', 'okay so ']
TAILS = [' please', ', thanks', ' thanks', ' cheers', ' pls', ' thank you', ', ta']


def restyle(r, q, args, spec):
    """Mixed registers: a spoken filler, a polite tail, or typed all lower case without the full stop.

    Lower case also lowers the free-text arguments taken word for word from the request, so a value
    stays "as said". A tail goes only where the request does not end on a value (the text of a
    message would gain a "please")."""
    free = [k for k, v in (args or {}).items()
            if isinstance(v, str) and spec and not spec['args'][k].get('values') and spec['args'][k].get('type') == 'string']
    x = r.random()
    if x < 0.15:
        q = q.lower().rstrip('.?!')
        if args:
            args = {k: (v.lower() if k in free and v.lower() in q else v) for k, v in args.items()}
        return q, args
    if x < 0.32:
        first = q.split(' ', 1)[0]
        keep = any(first.rstrip("',") in v for v in (args or {}).values() if isinstance(v, str)) or first in NAMES or first == 'I' \
            or first.startswith("I'")
        return r.choice(FILLERS) + (q if keep else q[:1].lower() + q[1:]), args
    if x < 0.45:
        body = q.rstrip('?.!')
        if not any(isinstance(v, str) and v and body.lower().endswith(v.lower().rstrip('?.!')) for v in (args or {}).values()):
            end = q[len(body):]
            return body + r.choice(TAILS) + end, args
    return q, args


# --- Where the stock model is weakest end to end: more sorter rows, in nine languages ---
# Each area has a few sentence patterns per language with slots (an app, a length of time, a day, a
# name), so a language's rows come from its own grammar, not from a list of fixed phrases. Beside
# each area are the requests it is mistaken for, labelled as the sorter prompt's own lines say.
# (area, the sorter's word); a "near:" area is a neighbour that must keep its own word.
WEAK_AREAS = {
    'snooze_app': 'missed', 'snooze_all': 'missed', 'catch_up': 'missed',
    'set_value': 'app_setting', 'described': 'app_setting', 'who_calls': 'app_setting', 'switch_app': 'app_setting',
    'free_time': 'calendar', 'switch_phone': 'phone_setting',
    'near:alarm_snooze': 'alarm', 'near:wake_in': 'alarm', 'near:remind_in': 'reminder', 'near:routine_later': 'routine',
    'near:delete_event': 'delete_event', 'near:delete_history': 'app_setting', 'near:captions': 'listening',
    'near:parked': 'location', 'near:quiet_phone_for': 'phone_setting', 'near:whats_on': 'calendar',
}
WEAK_APPS = ['Slack', 'WhatsApp', 'Teams', 'Instagram', 'Telegram', 'Gmail', 'Signal', 'Outlook', 'Duolingo', 'LinkedIn', 'Strava']
WEAK_SLOTS = {
    'en': {'dur': ['20 minutes', 'an hour', 'two hours', 'half an hour', '45 minutes', 'three hours'],
           'day': ['tomorrow', 'on Friday', 'on Monday', 'today', 'on Thursday'], 'do': ['water the plants', 'call the garage', 'take the bread out']},
    'de': {'dur': ['20 Minuten', 'eine Stunde', 'zwei Stunden', 'eine halbe Stunde', '45 Minuten', 'drei Stunden'],
           'day': ['morgen', 'am Freitag', 'am Montag', 'heute', 'am Donnerstag'], 'do': ['die Blumen zu gießen', 'die Werkstatt anzurufen', 'das Brot herauszunehmen']},
    'es': {'dur': ['20 minutos', 'una hora', 'dos horas', 'media hora', '45 minutos', 'tres horas'],
           'day': ['mañana', 'el viernes', 'el lunes', 'hoy', 'el jueves'], 'do': ['regar las plantas', 'llamar al taller', 'sacar el pan']},
    'fr': {'dur': ['20 minutes', 'une heure', 'deux heures', 'une demi-heure', '45 minutes', 'trois heures'],
           'day': ['demain', 'vendredi', 'lundi', 'aujourd\'hui', 'jeudi'], 'do': ['arroser les plantes', 'appeler le garage', 'sortir le pain']},
    'it': {'dur': ['20 minuti', 'un\'ora', 'due ore', 'mezz\'ora', '45 minuti', 'tre ore'],
           'day': ['domani', 'venerdì', 'lunedì', 'oggi', 'giovedì'], 'do': ['annaffiare le piante', 'chiamare l\'officina', 'togliere il pane']},
    'pt': {'dur': ['20 minutos', 'uma hora', 'duas horas', 'meia hora', '45 minutos', 'três horas'],
           'day': ['amanhã', 'na sexta', 'na segunda', 'hoje', 'na quinta'], 'do': ['regar as plantas', 'ligar à oficina', 'tirar o pão']},
    'nl': {'dur': ['20 minuten', 'een uur', 'twee uur', 'een half uur', '45 minuten', 'drie uur'],
           'day': ['morgen', 'vrijdag', 'maandag', 'vandaag', 'donderdag'], 'do': ['de planten water te geven', 'de garage te bellen', 'het brood eruit te halen']},
    'pl': {'dur': ['20 minut', 'godzinę', 'dwie godziny', 'pół godziny', '45 minut', 'trzy godziny'],
           'day': ['jutro', 'w piątek', 'w poniedziałek', 'dzisiaj', 'w czwartek'], 'do': ['podlać kwiaty', 'zadzwonić do warsztatu', 'wyjąć chleb']},
    'ja': {'dur': ['20分', '1時間', '2時間', '30分', '45分', '3時間'],
           'day': ['明日', '金曜日', '月曜日', '今日', '木曜日'], 'do': ['植物に水をやる', '修理工場に電話する', 'パンを取り出す']},
}
WEAK = {
    'en': {
        'snooze_app': ['Snooze {app} notifications for {dur}', 'Mute {app} for {dur}', 'No {app} alerts for the next {dur}', 'Keep {app} quiet for {dur}',
                       'Hold back anything from {app} for {dur}', '{app} can wait, silence its notifications for {dur}'],
        'snooze_all': ['Snooze all my notifications for {dur}', 'No notifications for the next {dur}', 'Hold every notification for {dur}',
                       'Quiet all notifications for {dur}', 'Pause my notifications, {dur} should do'],
        'catch_up': ['What did I miss while I was out?', 'Catch me up on my notifications', 'What came in from {app} while I was busy?',
                     'Anything from {n} while I was in the meeting?', 'Run me through what came in during lunch', 'What have I missed on {app}?'],
        'set_value': ['Keep audio recordings for {keep}', 'Set your wake word to {wake}', 'Change your language to {lang}', 'Make quiet hours start at {clock}',
                      'Keep videos for {keep} only', 'What is your wake word set to?', 'How long do you keep recordings at the moment?'],
        'described': ['Stop keeping what I say to you', 'Don\'t go online to answer me', 'Ask for my fingerprint whenever I open you',
                      'Don\'t say your answers out loud', 'Stop listening out for your name', 'Don\'t offer me follow-up questions any more',
                      'Don\'t remember the places I go'],
        'who_calls': ['Announce who is calling', 'Say the caller\'s name when the phone rings', 'Tell me who is ringing before I answer',
                      'Stop announcing callers', 'Read out who is calling from now on'],
        'switch_app': ['Turn app lock on', 'Switch off the wake word', 'Turn on quiet hours', 'Switch consent mode on', 'Turn off conversation notes',
                       'Switch on work hours'],
        'free_time': ['When am I free {day}?', 'Do I have a gap {day}?', 'Have I got {dur} free {day}?', 'Is there an open slot {day}?',
                      'Can I fit in {dur} {day}?', 'Am I free {day} or is it packed?'],
        'switch_phone': ['Turn the torch on', 'Switch wifi off', 'Turn Bluetooth on', 'Put the phone on silent', 'Turn do not disturb on'],
        'near:alarm_snooze': ['Snooze the alarm', 'Snooze my alarm for ten minutes', 'Let the alarm ring again in a bit, snooze it'],
        'near:wake_in': ['Wake me in {dur}', 'Set an alarm for {dur} from now', 'Ring an alarm in {dur}'],
        'near:remind_in': ['Remind me in {dur} to {do}', 'In {dur}, remind me to {do}', 'Give me a reminder in {dur} to check my notifications'],
        'near:routine_later': ['In {dur} tell me the weather', 'In {dur} read me my notifications', 'Every evening at ten, read out what I missed',
                               'Whenever {n} messages me, read it out'],
        'near:delete_event': ['Delete my meeting {day}', 'Cancel the dentist appointment {day}', 'Take the team lunch out of my calendar'],
        'near:delete_history': ['Delete the last hour', 'Forget everything you saved in the last {dur}', 'Erase what you kept from today'],
        'near:captions': ['Show live captions', 'Put what people are saying on screen as captions', 'Start listening to the conversation around me',
                          'Stop listening to the room'],
        'near:parked': ['Where did I park?', 'Where is my car?', 'Remind me where I left the car'],
        'near:quiet_phone_for': ['Do not disturb for {dur}', 'Put the phone on silent for {dur}', 'Keep the ringer off for {dur}'],
        'near:whats_on': ['What is on my calendar {day}?', 'Which meetings do I have {day}?', 'What have I got on {day}?'],
    },
    'de': {
        'snooze_app': ['Stelle die Benachrichtigungen von {app} für {dur} stumm', 'Keine Meldungen von {app} für {dur}', '{app} soll {dur} lang ruhig sein'],
        'snooze_all': ['Stelle alle Benachrichtigungen für {dur} stumm', 'Keine Benachrichtigungen in den nächsten {dur}', 'Halte alle Meldungen {dur} lang zurück'],
        'catch_up': ['Was habe ich verpasst?', 'Was kam von {app}, während ich weg war?', 'Fass mir zusammen, was während der Besprechung reinkam'],
        'set_value': ['Bewahre Tonaufnahmen {keep} auf', 'Ändere dein Aktivierungswort in {wake}', 'Stelle deine Sprache auf {lang}', 'Die Ruhezeiten sollen um {clock} Uhr beginnen'],
        'described': ['Merk dir nicht mehr, was ich sage', 'Geh für Antworten nicht mehr ins Internet', 'Frag nach meinem Fingerabdruck, wenn ich dich öffne',
                      'Lies deine Antworten nicht mehr laut vor'],
        'who_calls': ['Sag an, wer anruft', 'Nenne den Namen des Anrufers, wenn das Telefon klingelt', 'Sag nicht mehr an, wer anruft'],
        'switch_app': ['Schalte die App-Sperre ein', 'Schalte das Aktivierungswort aus', 'Schalte die Ruhezeiten ein', 'Schalte die Arbeitszeiten aus'],
        'free_time': ['Wann habe ich {day} Zeit?', 'Habe ich {day} eine Lücke?', 'Habe ich {day} {dur} frei?', 'Bin ich {day} frei?'],
        'switch_phone': ['Schalte die Taschenlampe ein', 'Schalte das WLAN aus', 'Mach Bluetooth an', 'Stell das Handy auf lautlos'],
        'near:alarm_snooze': ['Schlummern', 'Lass den Wecker in zehn Minuten noch einmal klingeln'],
        'near:wake_in': ['Weck mich in {dur}', 'Stell einen Wecker in {dur}'],
        'near:remind_in': ['Erinnere mich in {dur} daran, {do}'],
        'near:routine_later': ['Sag mir in {dur} das Wetter', 'Lies mir jeden Abend um zehn vor, was ich verpasst habe'],
        'near:delete_event': ['Lösche meinen Termin {day}', 'Sag den Zahnarzttermin {day} ab'],
        'near:delete_history': ['Lösche die letzte Stunde', 'Vergiss alles, was du in den letzten {dur} gespeichert hast'],
        'near:captions': ['Zeig Live-Untertitel an', 'Hör auf, dem Gespräch im Raum zuzuhören'],
        'near:parked': ['Wo habe ich geparkt?', 'Wo steht mein Auto?'],
        'near:quiet_phone_for': ['Nicht stören für {dur}', 'Stell das Handy für {dur} auf lautlos'],
        'near:whats_on': ['Was steht {day} in meinem Kalender?', 'Welche Termine habe ich {day}?'],
    },
    'es': {
        'snooze_app': ['Silencia las notificaciones de {app} durante {dur}', 'Nada de avisos de {app} durante {dur}', 'Que {app} no me avise en {dur}'],
        'snooze_all': ['Silencia todas las notificaciones durante {dur}', 'Sin notificaciones durante {dur}', 'Pospón todos los avisos {dur}'],
        'catch_up': ['¿Qué me he perdido?', '¿Qué llegó de {app} mientras estaba fuera?', 'Ponme al día con lo que entró durante la reunión'],
        'set_value': ['Guarda las grabaciones de audio durante {keep}', 'Cambia tu palabra de activación a {wake}', 'Pon tu idioma en {lang}', 'Que las horas de silencio empiecen a las {clock}'],
        'described': ['Deja de guardar lo que te digo', 'No busques en internet para responderme', 'Pídeme la huella cuando te abra', 'No digas tus respuestas en voz alta'],
        'who_calls': ['Di quién llama', 'Di el nombre de quien llama cuando suene el teléfono', 'Deja de anunciar quién llama'],
        'switch_app': ['Activa el bloqueo de la aplicación', 'Desactiva la palabra de activación', 'Activa las horas de silencio', 'Desactiva las horas de trabajo'],
        'free_time': ['¿Cuándo estoy libre {day}?', '¿Tengo un hueco {day}?', '¿Tengo {dur} libre {day}?', '¿Estoy libre {day}?'],
        'switch_phone': ['Enciende la linterna', 'Apaga el wifi', 'Activa el Bluetooth', 'Pon el teléfono en silencio'],
        'near:alarm_snooze': ['Pospón la alarma', 'Que la alarma vuelva a sonar en diez minutos'],
        'near:wake_in': ['Despiértame en {dur}', 'Pon una alarma dentro de {dur}'],
        'near:remind_in': ['Recuérdame en {dur} {do}'],
        'near:routine_later': ['Dentro de {dur} dime el tiempo', 'Cada noche a las diez léeme lo que me he perdido'],
        'near:delete_event': ['Borra mi reunión de {day}', 'Cancela la cita del dentista de {day}'],
        'near:delete_history': ['Borra la última hora', 'Olvida todo lo que guardaste en {dur}'],
        'near:captions': ['Muestra subtítulos en directo', 'Deja de escuchar la conversación de la sala'],
        'near:parked': ['¿Dónde he aparcado?', '¿Dónde está mi coche?'],
        'near:quiet_phone_for': ['No molestar durante {dur}', 'Pon el teléfono en silencio durante {dur}'],
        'near:whats_on': ['¿Qué tengo en el calendario {day}?', '¿Qué reuniones tengo {day}?'],
    },
    'fr': {
        'snooze_app': ['Mets les notifications de {app} en pause pendant {dur}', 'Pas d\'alertes de {app} pendant {dur}', 'Que {app} se taise pendant {dur}'],
        'snooze_all': ['Mets toutes les notifications en pause pendant {dur}', 'Aucune notification pendant {dur}', 'Retiens toutes les alertes pendant {dur}'],
        'catch_up': ['Qu\'est-ce que j\'ai manqué ?', 'Qu\'est-ce qui est arrivé de {app} pendant mon absence ?', 'Résume-moi ce qui est arrivé pendant la réunion'],
        'set_value': ['Garde les enregistrements audio pendant {keep}', 'Change ton mot d\'activation en {wake}', 'Mets ta langue en {lang}', 'Les heures calmes doivent commencer à {clock} h'],
        'described': ['Arrête de garder ce que je te dis', 'Ne va plus sur internet pour me répondre', 'Demande mon empreinte quand je t\'ouvre', 'Ne dis plus tes réponses à voix haute'],
        'who_calls': ['Annonce qui appelle', 'Dis le nom de la personne qui appelle quand le téléphone sonne', 'N\'annonce plus qui appelle'],
        'switch_app': ['Active le verrouillage de l\'application', 'Désactive le mot d\'activation', 'Active les heures calmes', 'Désactive les heures de travail'],
        'free_time': ['Quand est-ce que je suis libre {day} ?', 'Est-ce que j\'ai un créneau {day} ?', 'Ai-je {dur} de libre {day} ?', 'Je suis libre {day} ?'],
        'switch_phone': ['Allume la lampe torche', 'Coupe le wifi', 'Active le Bluetooth', 'Mets le téléphone en silencieux'],
        'near:alarm_snooze': ['Répète l\'alarme', 'Fais resonner le réveil dans dix minutes'],
        'near:wake_in': ['Réveille-moi dans {dur}', 'Mets une alarme dans {dur}'],
        'near:remind_in': ['Rappelle-moi dans {dur} d\'{do}'],
        'near:routine_later': ['Dans {dur}, dis-moi la météo', 'Chaque soir à dix heures, lis-moi ce que j\'ai manqué'],
        'near:delete_event': ['Supprime ma réunion de {day}', 'Annule le rendez-vous chez le dentiste de {day}'],
        'near:delete_history': ['Supprime la dernière heure', 'Oublie tout ce que tu as gardé depuis {dur}'],
        'near:captions': ['Affiche les sous-titres en direct', 'Arrête d\'écouter la conversation dans la pièce'],
        'near:parked': ['Où est-ce que je me suis garé ?', 'Où est ma voiture ?'],
        'near:quiet_phone_for': ['Ne pas déranger pendant {dur}', 'Mets le téléphone en silencieux pendant {dur}'],
        'near:whats_on': ['Qu\'est-ce que j\'ai dans mon agenda {day} ?', 'Quelles réunions ai-je {day} ?'],
    },
    'it': {
        'snooze_app': ['Silenzia le notifiche di {app} per {dur}', 'Niente avvisi da {app} per {dur}', 'Tieni {app} in silenzio per {dur}'],
        'snooze_all': ['Silenzia tutte le notifiche per {dur}', 'Nessuna notifica per {dur}', 'Trattieni tutti gli avvisi per {dur}'],
        'catch_up': ['Che cosa mi sono perso?', 'Che cosa è arrivato da {app} mentre ero via?', 'Riassumimi quello che è arrivato durante la riunione'],
        'set_value': ['Conserva le registrazioni audio per {keep}', 'Cambia la tua parola di attivazione in {wake}', 'Imposta la tua lingua su {lang}', 'Le ore di silenzio devono iniziare alle {clock}'],
        'described': ['Smetti di conservare quello che ti dico', 'Non andare su internet per rispondermi', 'Chiedimi l\'impronta quando ti apro', 'Non dire le risposte ad alta voce'],
        'who_calls': ['Annuncia chi chiama', 'Di\' il nome di chi chiama quando squilla il telefono', 'Smetti di annunciare chi chiama'],
        'switch_app': ['Attiva il blocco dell\'app', 'Disattiva la parola di attivazione', 'Attiva le ore di silenzio', 'Disattiva le ore di lavoro'],
        'free_time': ['Quando sono libero {day}?', 'Ho un buco {day}?', 'Ho {dur} libera {day}?', 'Sono libero {day}?'],
        'switch_phone': ['Accendi la torcia', 'Spegni il wifi', 'Attiva il Bluetooth', 'Metti il telefono in silenzioso'],
        'near:alarm_snooze': ['Posticipa la sveglia', 'Fai suonare di nuovo la sveglia tra dieci minuti'],
        'near:wake_in': ['Svegliami tra {dur}', 'Metti una sveglia tra {dur}'],
        'near:remind_in': ['Ricordami tra {dur} di {do}'],
        'near:routine_later': ['Tra {dur} dimmi che tempo fa', 'Ogni sera alle dieci leggimi quello che mi sono perso'],
        'near:delete_event': ['Elimina la mia riunione di {day}', 'Annulla l\'appuntamento dal dentista di {day}'],
        'near:delete_history': ['Elimina l\'ultima ora', 'Dimentica tutto quello che hai salvato in {dur}'],
        'near:captions': ['Mostra i sottotitoli in tempo reale', 'Smetti di ascoltare la conversazione nella stanza'],
        'near:parked': ['Dove ho parcheggiato?', 'Dov\'è la mia macchina?'],
        'near:quiet_phone_for': ['Non disturbare per {dur}', 'Metti il telefono in silenzioso per {dur}'],
        'near:whats_on': ['Che cosa ho in calendario {day}?', 'Quali riunioni ho {day}?'],
    },
    'pt': {
        'snooze_app': ['Silencia as notificações do {app} durante {dur}', 'Nada de avisos do {app} durante {dur}', 'Mantém o {app} calado durante {dur}'],
        'snooze_all': ['Silencia todas as notificações durante {dur}', 'Sem notificações durante {dur}', 'Segura todos os avisos durante {dur}'],
        'catch_up': ['O que é que eu perdi?', 'O que chegou do {app} enquanto estive fora?', 'Resume-me o que chegou durante a reunião'],
        'set_value': ['Guarda as gravações de áudio durante {keep}', 'Muda a tua palavra de ativação para {wake}', 'Põe o teu idioma em {lang}', 'As horas de silêncio devem começar às {clock}'],
        'described': ['Deixa de guardar o que eu te digo', 'Não vás à internet para me responder', 'Pede a minha impressão digital quando te abro', 'Não digas as respostas em voz alta'],
        'who_calls': ['Anuncia quem está a ligar', 'Diz o nome de quem liga quando o telefone tocar', 'Deixa de anunciar quem liga'],
        'switch_app': ['Ativa o bloqueio da aplicação', 'Desativa a palavra de ativação', 'Ativa as horas de silêncio', 'Desativa as horas de trabalho'],
        'free_time': ['Quando é que estou livre {day}?', 'Tenho uma folga {day}?', 'Tenho {dur} livre {day}?', 'Estou livre {day}?'],
        'switch_phone': ['Liga a lanterna', 'Desliga o wifi', 'Liga o Bluetooth', 'Põe o telemóvel em silêncio'],
        'near:alarm_snooze': ['Adia o alarme', 'Faz o alarme tocar outra vez daqui a dez minutos'],
        'near:wake_in': ['Acorda-me daqui a {dur}', 'Põe um alarme para daqui a {dur}'],
        'near:remind_in': ['Lembra-me daqui a {dur} de {do}'],
        'near:routine_later': ['Daqui a {dur} diz-me o tempo', 'Todas as noites às dez lê-me o que perdi'],
        'near:delete_event': ['Apaga a minha reunião de {day}', 'Cancela a consulta no dentista de {day}'],
        'near:delete_history': ['Apaga a última hora', 'Esquece tudo o que guardaste em {dur}'],
        'near:captions': ['Mostra legendas em direto', 'Deixa de ouvir a conversa na sala'],
        'near:parked': ['Onde é que estacionei?', 'Onde está o meu carro?'],
        'near:quiet_phone_for': ['Não incomodar durante {dur}', 'Põe o telemóvel em silêncio durante {dur}'],
        'near:whats_on': ['O que tenho no calendário {day}?', 'Que reuniões tenho {day}?'],
    },
    'nl': {
        'snooze_app': ['Zet de meldingen van {app} {dur} op stil', 'Geen meldingen van {app} gedurende {dur}', 'Houd {app} {dur} stil'],
        'snooze_all': ['Zet alle meldingen {dur} op stil', 'Geen meldingen gedurende {dur}', 'Houd alle meldingen {dur} tegen'],
        'catch_up': ['Wat heb ik gemist?', 'Wat kwam er binnen van {app} terwijl ik weg was?', 'Vat samen wat er tijdens de vergadering binnenkwam'],
        'set_value': ['Bewaar geluidsopnamen {keep}', 'Verander je activeringswoord in {wake}', 'Zet je taal op {lang}', 'Laat de stille uren om {clock} uur beginnen'],
        'described': ['Bewaar niet langer wat ik tegen je zeg', 'Ga niet meer online om te antwoorden', 'Vraag om mijn vingerafdruk als ik je open', 'Zeg je antwoorden niet meer hardop'],
        'who_calls': ['Zeg wie er belt', 'Noem de naam van de beller als de telefoon gaat', 'Zeg niet meer wie er belt'],
        'switch_app': ['Zet de app-vergrendeling aan', 'Zet het activeringswoord uit', 'Zet de stille uren aan', 'Zet de werkuren uit'],
        'free_time': ['Wanneer ben ik {day} vrij?', 'Heb ik {day} een gaatje?', 'Heb ik {day} {dur} vrij?', 'Ben ik {day} vrij?'],
        'switch_phone': ['Zet de zaklamp aan', 'Zet de wifi uit', 'Zet bluetooth aan', 'Zet de telefoon op stil'],
        'near:alarm_snooze': ['Sluimer de wekker', 'Laat de wekker over tien minuten opnieuw afgaan'],
        'near:wake_in': ['Maak me over {dur} wakker', 'Zet een wekker over {dur}'],
        'near:remind_in': ['Herinner me er over {dur} aan {do}'],
        'near:routine_later': ['Vertel me over {dur} het weer', 'Lees me elke avond om tien uur voor wat ik heb gemist'],
        'near:delete_event': ['Verwijder mijn afspraak van {day}', 'Zeg de tandartsafspraak van {day} af'],
        'near:delete_history': ['Verwijder het laatste uur', 'Vergeet alles wat je in {dur} hebt opgeslagen'],
        'near:captions': ['Toon live ondertiteling', 'Stop met luisteren naar het gesprek in de kamer'],
        'near:parked': ['Waar heb ik geparkeerd?', 'Waar staat mijn auto?'],
        'near:quiet_phone_for': ['Niet storen gedurende {dur}', 'Zet de telefoon {dur} op stil'],
        'near:whats_on': ['Wat staat er {day} in mijn agenda?', 'Welke afspraken heb ik {day}?'],
    },
    'pl': {
        'snooze_app': ['Wycisz powiadomienia z {app} na {dur}', 'Żadnych powiadomień z {app} przez {dur}', 'Niech {app} milczy przez {dur}'],
        'snooze_all': ['Wycisz wszystkie powiadomienia na {dur}', 'Żadnych powiadomień przez {dur}', 'Wstrzymaj wszystkie powiadomienia na {dur}'],
        'catch_up': ['Co mnie ominęło?', 'Co przyszło z {app}, kiedy mnie nie było?', 'Streść mi, co przyszło podczas spotkania'],
        'set_value': ['Przechowuj nagrania dźwiękowe przez {keep}', 'Zmień swoje słowo wybudzające na {wake}', 'Ustaw swój język na {lang}', 'Godziny ciszy mają zaczynać się o {clock}'],
        'described': ['Przestań zachowywać to, co do ciebie mówię', 'Nie szukaj odpowiedzi w internecie', 'Proś o odcisk palca, kiedy cię otwieram', 'Nie mów odpowiedzi na głos'],
        'who_calls': ['Mów, kto dzwoni', 'Podawaj imię dzwoniącego, gdy dzwoni telefon', 'Przestań mówić, kto dzwoni'],
        'switch_app': ['Włącz blokadę aplikacji', 'Wyłącz słowo wybudzające', 'Włącz godziny ciszy', 'Wyłącz godziny pracy'],
        'free_time': ['Kiedy mam czas {day}?', 'Czy mam wolną chwilę {day}?', 'Czy mam {day} wolne {dur}?', 'Czy jestem {day} wolny?'],
        'switch_phone': ['Włącz latarkę', 'Wyłącz wifi', 'Włącz Bluetooth', 'Wycisz telefon'],
        'near:alarm_snooze': ['Włącz drzemkę', 'Niech budzik zadzwoni jeszcze raz za dziesięć minut'],
        'near:wake_in': ['Obudź mnie za {dur}', 'Ustaw budzik za {dur}'],
        'near:remind_in': ['Przypomnij mi za {dur}, żeby {do}'],
        'near:routine_later': ['Za {dur} powiedz mi, jaka jest pogoda', 'Co wieczór o dziesiątej czytaj mi, co mnie ominęło'],
        'near:delete_event': ['Usuń moje spotkanie {day}', 'Odwołaj wizytę u dentysty {day}'],
        'near:delete_history': ['Usuń ostatnią godzinę', 'Zapomnij wszystko, co zapisałeś przez {dur}'],
        'near:captions': ['Pokaż napisy na żywo', 'Przestań słuchać rozmowy w pokoju'],
        'near:parked': ['Gdzie zaparkowałem?', 'Gdzie jest mój samochód?'],
        'near:quiet_phone_for': ['Nie przeszkadzać przez {dur}', 'Wycisz telefon na {dur}'],
        'near:whats_on': ['Co mam w kalendarzu {day}?', 'Jakie mam spotkania {day}?'],
    },
    'ja': {
        'snooze_app': ['{app}の通知を{dur}止めて', '{dur}のあいだ{app}の通知を出さないで', '{app}を{dur}ミュートして'],
        'snooze_all': ['すべての通知を{dur}止めて', '{dur}のあいだ通知を出さないで', '通知を全部{dur}保留にして'],
        'catch_up': ['見逃した通知を教えて', '留守のあいだに{app}から何が来た？', '会議中に届いたものをまとめて'],
        'set_value': ['音声の録音を{keep}保存して', 'ウェイクワードを{wake}に変えて', 'あなたの言語を{lang}にして', 'おやすみ時間を{clock}時に始めて'],
        'described': ['私が言ったことを保存するのをやめて', '答えるためにネットを使わないで', '開くときに指紋を求めて', '答えを声に出さないで'],
        'who_calls': ['誰からの電話か読み上げて', '電話が鳴ったら相手の名前を言って', '誰からの電話か読み上げるのをやめて'],
        'switch_app': ['アプリのロックをオンにして', 'ウェイクワードをオフにして', 'おやすみ時間をオンにして', '勤務時間をオフにして'],
        'free_time': ['{day}はいつ空いている？', '{day}に空き時間はある？', '{day}に{dur}の空きはある？', '{day}は空いている？'],
        'switch_phone': ['ライトをつけて', 'Wi-Fiを切って', 'Bluetoothをオンにして', 'マナーモードにして'],
        'near:alarm_snooze': ['アラームをスヌーズして', 'アラームを10分後にもう一度鳴らして'],
        'near:wake_in': ['{dur}後に起こして', '{dur}後にアラームをセットして'],
        'near:remind_in': ['{dur}後に{do}ようリマインドして'],
        'near:routine_later': ['{dur}後に天気を教えて', '毎晩10時に見逃した通知を読み上げて'],
        'near:delete_event': ['{day}の会議を削除して', '{day}の歯医者の予約をキャンセルして'],
        'near:delete_history': ['直近の1時間を削除して', 'この{dur}に保存したものを全部忘れて'],
        'near:captions': ['ライブ字幕を表示して', '部屋の会話を聞くのをやめて'],
        'near:parked': ['どこに駐車した？', '私の車はどこ？'],
        'near:quiet_phone_for': ['{dur}のあいだおやすみモードにして', '{dur}マナーモードにして'],
        'near:whats_on': ['{day}の予定は何がある？', '{day}の会議はどれ？'],
    },
}
# Slots that are the same in every language: how long things are kept, a wake word, a language, a clock hour.
WEAK_VALUES = {'keep': {'en': ['30 days', 'a week', 'two weeks'], 'de': ['30 Tage', 'eine Woche', 'zwei Wochen'],
                        'es': ['30 días', 'una semana', 'dos semanas'], 'fr': ['30 jours', 'une semaine', 'deux semaines'],
                        'it': ['30 giorni', 'una settimana', 'due settimane'], 'pt': ['30 dias', 'uma semana', 'duas semanas'],
                        'nl': ['30 dagen', 'een week', 'twee weken'], 'pl': ['30 dni', 'tydzień', 'dwa tygodnie'],
                        'ja': ['30日間', '1週間', '2週間']},
               'wake': ['Hey Pip', 'Computer', 'Okay Buddy', 'Juno'], 'clock': ['21', '22', '23'],
               'lang': {'en': ['German', 'Spanish', 'Dutch'], 'de': ['Englisch', 'Spanisch', 'Polnisch'], 'es': ['inglés', 'alemán', 'francés'],
                        'fr': ['anglais', 'allemand', 'italien'], 'it': ['inglese', 'tedesco', 'spagnolo'], 'pt': ['inglês', 'alemão', 'francês'],
                        'nl': ['Engels', 'Duits', 'Frans'], 'pl': ['angielski', 'niemiecki', 'hiszpański'], 'ja': ['英語', 'ドイツ語', 'スペイン語']}}
# Two requests in one message, from two areas: the joining word of each language.
WEAK_AND = {'en': ['{a} and {b}', '{a}, then {b}', '{a}. Also, {b}'], 'de': ['{a} und {b}', '{a}, danach {b}'], 'es': ['{a} y {b}', '{a}, luego {b}'],
            'fr': ['{a} et {b}', '{a}, puis {b}'], 'it': ['{a} e {b}', '{a}, poi {b}'], 'pt': ['{a} e {b}', '{a}, depois {b}'],
            'nl': ['{a} en {b}', '{a}, daarna {b}'], 'pl': ['{a} i {b}', '{a}, a potem {b}'], 'ja': ['{a}。それから、{b}', '{a}。あと、{b}']}
# The pairs that are asked together: both parts are things to do now (not a question about what was missed twice).
WEAK_PAIRS = [('snooze_app', 'switch_phone'), ('snooze_all', 'near:wake_in'), ('switch_phone', 'snooze_app'), ('who_calls', 'switch_phone'),
              ('free_time', 'snooze_all'), ('switch_app', 'near:quiet_phone_for'), ('catch_up', 'switch_phone'),
              ('near:whats_on', 'snooze_app'), ('switch_phone', 'near:remind_in'), ('near:delete_history', 'switch_phone')]


def weak_one(r, lang, area):
    """One request of an area in a language: (request, the sorter's word)."""
    s = WEAK_SLOTS[lang]
    t = r.choice(WEAK[lang][area])
    q = t.format(app=r.choice(WEAK_APPS), dur=r.choice(s['dur']), day=r.choice(s['day']), n=r.choice(NAMES), do=r.choice(s['do']),
                 keep=r.choice(WEAK_VALUES['keep'][lang]), wake=r.choice(WEAK_VALUES['wake']), clock=r.choice(WEAK_VALUES['clock']),
                 lang=r.choice(WEAK_VALUES['lang'][lang]))
    return q, WEAK_AREAS[area]


def weak_two(r, lang):
    """Two requests of two areas in one message: (request, "word, word")."""
    a, b = r.choice(WEAK_PAIRS)
    (qa, la), (qb, lb) = weak_one(r, lang, a), weak_one(r, lang, b)
    # The second part starts in lower case, unless it starts with a name (an app, Bluetooth) or is Japanese.
    names = tuple(WEAK_APPS) + ('Bluetooth', 'Wi-Fi', 'WLAN')
    low = (lambda x: x) if lang == 'ja' else (lambda x: x if x.startswith(names) else x[:1].lower() + x[1:])
    qa = qa.rstrip('?.？。 ').lstrip('¿')
    return r.choice(WEAK_AND[lang]).format(a=qa, b=low(qb.lstrip('¿'))), f'{la}, {lb}'


# Smart home is its own tool only when it is switched on (render.ts reads the state): its rows, and the
# phone's and Sidekick's switches asked in that state, which keep their own words.
WEAK_SMART = [('Turn off the living room lights', 'smart_home'), ('Switch the hallway lamp on', 'smart_home'),
              ('Set the bedroom heating to 19 degrees', 'smart_home'), ('Schalte das Licht im Wohnzimmer aus', 'smart_home'),
              ('Apaga las luces del salón', 'smart_home'), ('Éteins les lumières du salon', 'smart_home'),
              ('Spegni le luci del soggiorno', 'smart_home'), ('Desliga as luzes da sala', 'smart_home'),
              ('Doe de lampen in de woonkamer uit', 'smart_home'), ('Wyłącz światła w salonie', 'smart_home'), ('リビングの電気を消して', 'smart_home')]


# Tools whose pick depends on the camera, a photo or the screen: their rows keep their own state.
STATE_DECIDES = {'look', 'look_now', 'camera', 'camera_setting', 'camera_app', 'scan', 'watch', 'stop_watching', 'list_watches',
                 'screen_text', 'last_photo', 'lens_search', 'edit_photo', 'receipt_rows', 'draft', 'reading', 'mailbox',
                 'name_voice', 'smart_home', 'card', 'file_action', 'save_as', 'repeat', 'translate', 'clipboard', 'phone_info',
                 'make_picture', 'find_on_phone', 'note', 'interpreter', 'listening', 'play_recording', 'help'}
# The states a plain request may come in (render.ts writes them into the request line as the app does).
PLAIN_STATES = [{'camera': True}, {'camera': True}, {'screen': True}, {'heard': {'voice': 'owner', 'named': True}},
                {'heard': {'voice': 'owner', 'reply': True}}, {'heard': {'voice': 'unsure', 'named': True}}]


def not_english(q):
    """Written in another language: a letter outside ASCII, or one of the few words these templates open with."""
    return bool(re.search(r'[^\x00-\x7f]', q.replace('\u2019', "'"))) or \
        bool(re.match(r'(Pon|Sube|Dime|Llama|Activa|Desactiva|Deja|Di|Busca|Para|Stell|Mach|Wie|Starte|Pausiere|Schalte|Lies|Merk|Sag|Was|Schreib|Mets|Allume|'
                      r'Active|Arrête|Ne|Annonce|Quel|Rappelle|Attiva|Disattiva|Zet|Ativa|Przestań)\b', q))


def norm(q):
    return ' '.join(re.findall(r"[a-z0-9']+|[^\x00-\x7f]+", q.lower()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('schemas')
    ap.add_argument('out')
    ap.add_argument('--per-template', type=int, default=40)
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--weak', type=int, default=5, help='rows an area and language where the stock model is weakest (twice that in English)')
    o = ap.parse_args()
    r = random.Random(o.seed)
    tools = {t['name']: t for t in json.load(open(o.schemas))['tools'] if t['sorter']}
    rows, seen, skipped, styled = [], {}, {}, {}
    clashes = 0

    def add(q, label, tool, args, kind, base=None, ctx=None, group=None, lang=None):
        """One row per request: the same words twice (in any case or punctuation) are kept once, and a
        sentence at most three times with a different filler or tail, so a tool with few templates
        is not padded out with near copies."""
        nonlocal clashes
        key = norm(q)
        if key in seen:
            clashes += seen[key] != (label, tool)
            return False
        b = norm(base or q)
        if styled.get(b, 0) >= 3:
            return False
        styled[b] = styled.get(b, 0) + 1
        seen[key] = (label, tool)
        rows.append({'id': f'syn-{len(rows):05d}', 'q': q, 'label': label, 'tool': tool, 'args': args, 'kind': kind,
                     **({'ctx': ctx} if ctx else {}), **({'group': group, 'lang': lang} if group else {})})
        return True

    def fill_rows(name, gens):
        """Up to 2N distinct rows for the tool, shared between its generators; a generator whose
        templates run out of new sentences stops after enough tries."""
        target = -(-2 * o.per_template // len(gens))
        for g in gens:
            got = 0
            for _ in range(target * 25):
                if got >= target:
                    break
                q, args = g(r)
                if args is None:
                    continue
                bad = check_args(tools[name], args)
                if bad:
                    skipped[f'{name}: {bad}'] = skipped.get(f'{name}: {bad}', 0) + 1
                    continue
                q0, (q, args) = q, (q, args) if not_english(q) else restyle(r, q, args, tools[name])
                got += add(q, f'do:{name}', name, args, 'fill', q0)

    plain_from = len(rows)
    for name, gens in GENS.items():
        if name not in tools:
            print(f'skip {name}: not in the app\'s tool list', file=sys.stderr)
            continue
        fill_rows(name, gens)
    # One request in eight comes in a state of the app that has nothing to do with it (the live camera
    # on, the screen readable, heard by the microphone by name or just after an answer): its word is
    # the same. Not for tools that look through the camera or read the screen, where the state decides.
    for row in rows[plain_from:]:
        if row['tool'] not in STATE_DECIDES and r.random() < 0.125:
            row['ctx'] = dict(r.choice(PLAIN_STATES))
    for word, (gens, units) in ROUTES.items():
        target = int(units * o.per_template)
        got = 0
        for _ in range(target * 25):
            if got >= target:
                break
            q0 = r.choice(gens)(r)
            # Crisis rows get no cheery filler or "thanks"; some are typed in lower case.
            q = (q0.lower().rstrip('.') if r.random() < 0.3 else q0) if word == 'support' else restyle(r, q0, None, None)[0]
            got += add(q, word, None, None, 'route', q0)
    # Several things at once: every word must be one the sorter offers.
    got, target = 0, 9 * o.per_template
    for _ in range(target * 25):
        if got >= target:
            break
        q, label = multi(r)
        if all(w in tools or w in ('answer', 'memory', 'lookup', 'news', 'product') for w in label.split(', ')):
            # The English fillers and tails go on English requests only.
            q0, (q, _) = q, (q, None) if not_english(q) else restyle(r, q, None, None)
            got += add(q, label, None, None, 'route', q0)
    # The weak areas and their neighbours, in every language: so many rows an area and language
    # (--weak, 0 for none), then two requests in one message, then the smart home state.
    for lang in WEAK:
        for area in WEAK_AREAS:
            got, want = 0, o.weak if lang != 'en' else o.weak * 2
            if area.startswith('near:'):
                want = max(1, want // 2)
            for _ in range(want * 20):
                if got >= want:
                    break
                q, word = weak_one(r, lang, area)
                if word in tools:
                    got += add(q, f'do:{word}', None, None, 'route', group=f'weak:{area}', lang=lang)
        got = 0
        for _ in range(o.weak * 60):
            if got >= o.weak * 3:
                break
            q, label = weak_two(r, lang)
            got += add(q, label, None, None, 'route', group='weak:two', lang=lang)
    if o.weak and 'smart_home' in tools:
        for q, word in WEAK_SMART:
            add(q, f'do:{word}', None, None, 'route', group='weak:near:smart_home')
        for lang in WEAK:
            for area in ('switch_phone', 'snooze_app', 'switch_app'):
                q, word = weak_one(r, lang, area)
                add(q, f'do:{word}', None, None, 'route', ctx={'smartHome': True}, group=f'weak:{area}', lang=lang)
    # A photo or a file sent with a question about it: the state goes with the row.
    for _ in range(o.per_template * 3):
        q, label, ctx = ctx_rows(r)
        q0, (q, _) = q, restyle(r, q, None, None)
        add(q, label, None, None, 'route', q0, ctx)
    for tool, t in NONE_ROWS:
        if tool in tools:
            for _ in range(4):
                q0 = fmt(t, r)
                q, _ = restyle(r, q0, None, None)
                add(q, None, tool, {'none': True}, 'none', q0)
    for tool, v in CAN_ROWS:
        if tool in tools:
            for ask in r.sample(CAN_ASK, 4):
                add(ask.format(v=v), None, tool, {'help': True}, 'can')

    with open(o.out, 'w') as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + '\n')
    by = {}
    for row in rows:
        by[row['kind']] = by.get(row['kind'], 0) + 1
    missing = sorted(set(tools) - set(GENS))
    print(f'{len(rows)} rows {by}; {len(GENS)} tools with templates of {len(tools)} the sorter offers'
          f'{"; none for " + ", ".join(missing) if missing else ""}; {clashes} repeats with another label dropped')
    for k, n in sorted(skipped.items()):
        print(f'  skipped {n}: {k}', file=sys.stderr)


if __name__ == '__main__':
    main()
