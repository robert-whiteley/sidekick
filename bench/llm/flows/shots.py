import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from flowlib import parse
# (b) worked examples after the catalog. Made up, not bench items.
EXAMPLES = [
    ('Ring at 5:45 tomorrow so I wake up', 'alarm'),
    ('Remind me to call the bank at 3', 'reminder'),
    ('At 8 tonight read me the headlines', 'routine'),
    ('Switch the camera on', 'camera'),
    ('Use the back camera and lower the frame rate', 'camera_setting'),
    ("Don't listen in for a while", 'listening'),
    ('Let me know when a dog comes into view', 'watch'),
    ('Repeat that please', 'repeat'),
    ('Play back what Tom said in the meeting', 'play_recording'),
    ('Get me a taxi to the station', 'ride'),
    ('Text me a short poem', 'answer'),
    ('How does a timer app work?', 'answer'),
    ('Explain how vaccines work', 'answer'),
    ('How do I work out the area of a circle?', 'answer'),
    ("What's 15% of 80?", 'calculate'),
    ('What is the price of gold right now?', 'lookup'),
    ("What's in the news about AI today?", 'news'),
    ('When does my insurance renew?', 'memory'),
]


def system(d):
    ex = '\n'.join(f'Request: {q}\n{a}' for q, a in EXAMPLES)
    return d['system'] + '\nExamples:\n' + ex


SYSTEMS = {'main': system}
def route(ask, it, d): return parse(ask('main', it['prompt']), set(d['tools']))
