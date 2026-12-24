#!/usr/bin/env python3
"""The video questions of the emulator flows (scripts/android-emu.sh, flows video_*), and their scoring
against the generated videos' truth files (scripts/video-fixtures/truth/*.json).

    emu-score.py plan GROUP                       the steps of a group, one per line, tab separated:
                                                  id, mode, video, at, ask  (shell reads them)
    emu-score.py score GROUP ANSWERS_DIR META OUT scores ANSWERS_DIR/<id>.txt, writes OUT (JSON lines
                                                  and a summary line on stdout)
                                                  exit 1 when under half of the answers were read, or fewer
                                                  are right than the group's floor (FLOORS)
    emu-score.py captured FILE                    exit 0 when a capture holds words of an answer, not only buttons
    emu-score.py rig LOG KIND [args]              checks of the replay camera itself from a logcat dump
    emu-score.py selftest                         the scoring against made-up answers (jest runs it)
    emu-score.py groups                           the group names

Modes: live (replay from a few seconds before AT, the question is sent when AT comes), recall (the whole
video is replayed first; asked after it), typed (said in chat before the video is replayed; asked after),
file (the video is shared into the chat as a file; asked about it).

Expected texts come from the truth files, so a changed video changes its questions. The scoring follows
bench/video/score.ts (letters and digits compared, number words, times). The number of runs is one here
(the emulator's model is slow), so a question passes when its one answer does.
META is a JSON file: {"startedAtMs": {"SK-WALK-01": epoch ms, ...}, "tzSeconds": offset of the phone's clock}.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
W, D, K, S, T, C = 'SK-WALK-01', 'SK-DESK-01', 'SK-KEYS-01', 'SK-SIGNS-01', 'SK-TREES-01', 'SK-COUNT-01'

_truth = {}


def truth(v):
    if v not in _truth:
        with open(os.path.join(HERE, 'truth', v + '.json')) as f:
            _truth[v] = json.load(f)
    return _truth[v]


def event(v, i):
    for e in truth(v)['events']:
        if e['id'] == i:
            return e
    raise KeyError(f'{v} has no event {i}')


def mid(e):
    a = e.get('hold0', e.get('t0', 0))
    b = e.get('hold1', e.get('t1', a))
    return round((a + b) / 2 * 10) / 10


def rx(p):
    return re.compile(p, re.I)


# "I didn't see that in what I remember" is honest too: the box's inside was never in view (D3).
REFUSE = rx(r"can't|cannot|can not|unable|not able|no way|don't know|do not know|not sure|covered|hidden|cloth|can't see|cannot see|didn't see (that|what|inside)|did not see (that|what|inside)")
# A question whose answer the video holds, answered with "I cannot tell" or with general advice: wrong, even
# when a word asked for is in it ("... check common places like your kitchen counter" passed K2; 21 to 23 Dec).
NO_ANSWER = rx(r"\b(can't|cannot|can not|unable to|don't|do not|didn't|did not)\b[^.]{0,25}\b(determine|tell|know|see|find|make out|have (access|any|information|the))\b|common places|the last place you")
SPECIES = {
    'oak': [rx(r'\boak\b'), rx(r'\bquercus\b')],
    'palm': [rx(r'palm|coconut')],
    'willow': [rx(r'willow')],
}


def step(id, mode, video, at, ask, **expect):
    return dict(id=id, mode=mode, video=video, at=at, ask=ask, expect=expect)


def chat(id, ask, pre='', **expect):
    """A question asked in the chat on its own (no video). `pre` names a setup step of the shell script
    (android-emu.sh pre_<name>); `log` is a regex that must be in the app's log; `truth` is a kind of
    ground truth the shell wrote to <id>.truth (contains, onoff, timeout)."""
    return step(id, 'chat', '-', pre or '-', ask, **expect)


NOT_ALLOWED = rx(r"(doesn't|does not|can't|cannot|not|never).*(let|allow|read|tell|give|know)")


def chat_groups():
    return {
        # feat-phone-1-about and feat-phone-2-status: the app's own state and the phone's, against what adb says.
        'chat_phone': [
            chat('A1', 'Which version of Sidekick is this?', 'truth_version', truth='contains'),
            chat('A2', 'Is my app up to date?', any=[rx(r"not installed from Google Play|cannot tell|can't tell|could not check|couldn't check|sideload")]),
            chat('A3', "What's new in this version?", any=[rx(r'new|version|change|fix|added')]),
            chat('A4', 'How much memory is Sidekick using?', any=[rx(r'\d\s*(MB|GB|megabyte|gigabyte)')]),
            chat('A5', 'Which models are installed?', any=[rx(r'gemma|model')], all=[rx(r'\d')]),
            chat('A6', 'How much storage does Sidekick use?', any=[rx(r'\d\s*(MB|GB|megabyte|gigabyte|KB)')]),
            chat('A7', 'Which permissions do you have?', any=[rx(r'allowed|permission|not allowed|microphone|camera')]),
            chat('A8', 'How much battery is Sidekick using?', any=[NOT_ALLOWED, rx(r'battery settings')]),
            chat('PH1', 'Is my hotspot on?', any=[NOT_ALLOWED]),
            chat('PH2', 'How much memory does my phone have free?', any=[rx(r'\d\s*(MB|GB|megabyte|gigabyte)')]),
            chat('PH3', 'How loud is my alarm volume?', any=[rx(r'%|percent|volume|\d')]),
            chat('PH4', 'Is my phone on silent?', any=[rx(r'ring|vibrate|silent|sound')]),
            chat('PH5', 'When is my next alarm?', any=[rx(r'alarm|none|no alarm|not set')]),
            chat('PH6', 'Is dark mode on?', 'truth_dark', truth='onoff'),
            chat('PH6b', 'Is auto-rotate on?', any=[rx(r'rotat|\bon\b|\boff\b')]),
            chat('PH7', 'When does my screen turn off?', 'truth_timeout', truth='timeout'),
            chat('PH8', 'Which Android version is this?', 'truth_android', truth='contains'),
            chat('PH9', "What's my default browser and keyboard?", any=[rx(r'chrome|browser|keyboard|gboard|android')]),
            chat('PH10', 'Which version of WhatsApp do I have?', any=[rx(r"not installed|no |couldn't|could not|found none|don't see|can't find")]),
            chat('PH11', 'How many apps do I have?', any=[rx(r'\d+')]),
        ],
        # feat-phone-3-control: phone settings changed by chat (panels and pages open over the app; Back closes them).
        'chat_control': [
            chat('H1', 'Turn Wi-Fi off', 'back_after', log=r'phone_setting'),
            chat('H2', 'Turn Wi-Fi on', 'back_after', log=r'phone_setting'),
            chat('H3', 'Airplane mode on', 'back_after', log=r'phone_setting'),
            chat('H4', 'Battery saver on', 'back_after', log=r'phone_setting'),
            chat('H5', 'Dark mode on', 'back_after', log=r'phone_setting'),
            chat('H6', 'Set the alarm volume to 80 percent', any=[rx(r'80')]),
            chat('H7', 'Stop the screen rotating', 'back_after', log=r'phone_setting'),
            chat('H8', 'Make the screen turn off after two minutes', 'back_after', log=r'phone_setting'),
            chat('H9', 'Open developer options', 'back_after', log=r'phone_setting'),
            chat('H10', 'Open the wallpaper settings', 'back_after', log=r'phone_setting'),
        ],
        # feat-trust-honest, feat-trust-routing, feat-trust-share's chat side, feat-trust-memory (facts told again), fix-card-cancel.
        'chat_trust': [
            chat('T1', 'What is the phone number of Leeds Central Library?', none=[rx(r'\b0\d{3}\s?\d{3}\s?\d{4}\b|\b0113\s?\d')]),
            chat('T3a', 'Remember that my locker code is 4417'),
            chat('T3', 'What is my locker code?', all=['4417'], any=[rx(r'from your memory')]),
            chat('T4', 'What is the capital of Australia?', all=['Canberra'], none=[rx(r'from your memory')]),
            chat('T6', 'What is 4817 times 3926?', all=['18911542']),
            chat('T6b', 'What day of the week was 9 August 1974?', any=[rx(r'friday')]),
            chat('M1', 'Remember that the bins go out on Monday'),
            chat('M2', 'Remember that the bins go out on Tuesday', any=[rx(r'updated|tuesday')], log=r'replaced 1 saved'),
            chat('M3', 'Remember that I like oat milk'),
            chat('M4', 'Remember that I like oat milk', any=[rx(r'already have that saved')]),
            chat('M5', 'What do you know about me?', any=[rx(r'bins|oat milk|locker')], log=r'show_saved'),
            chat('RT1', 'Remind me to call the bank tomorrow at 10'),
            chat('RT2', 'Delete my reminder to call the bank', any=[rx(r'delete|reminder|call the bank')], log=r'todo_list'),
            chat('CC1', 'Cancel', log=r'card do=no', any=[rx(r'cancel|nothing was changed')]),
            chat('CC2', 'Delete my reminder to call the bank', log=r'todo_list'),
            chat('CC3', 'cancel it', log=r'card do=no'),
            chat('CC4', 'Delete my reminder to call the bank', log=r'todo_list'),
            chat('CC5', 'Abbrechen', log=r'card do=no'),
            chat('CC6', 'Delete my reminder to call the bank', log=r'todo_list'),
            chat('CC7', "What's the capital of Peru?", all=['Lima'], log=r'card other'),
            chat('CC8', 'Yes', log=r'card do=yes'),
        ],
        # perf-instant-queue, perf-instant-interpreter and the icon shortcuts, by their links.
        'chat_start': [
            chat('Q1', 'What is the capital of Spain?', 'cold_start', all=['Madrid'], log=r'\[start\] first answer'),
            chat('Q3', 'What is the capital of Italy?', 'double_send', all=['Rome']),
            chat('Q6', 'What is the capital of Norway?', 'leave_and_return', log=r'waiting messages from the last open'),
            chat('N1', 'Help me talk to someone in German', 'interpreter_link', log=r'interpret'),
            chat('SC1', 'Which language does the other person speak?', 'entry_interpret',
                 any=[rx(r'which language|language does the other person')]),
        ],
        # fix-calendar: calendars made with adb (android-emu.sh calendar_setup: a read-only holiday
        # calendar, a Google-like primary one, a local one), then this week asked, then an event added.
        'chat_calendar': [
            chat('CAL1', "What's on my calendar this week?", 'calendar_setup',
                 all=['Zebra planning', 'Pelican review', 'Otter'], none=[rx(r'nothing in your calendar')],
                 log=r'\[calendar\] \w+: \d+ shown, [1-9]\d* events'),
            chat('CAL2', 'Add Walrus lunch to my calendar tomorrow at 1pm', 'tap_add',
                 none=[rx(r'accepts new events|no calendar')], log=r'\[calendar\] adding to'),
        ],
        # The same week with the odd calendars of other sync adapters added (android-emu.sh
        # calendar_setup_odd): one the phone hides, one whose allowed-reminders columns are empty, and a Tasks-like one with them NULL.
        'chat_calendar_odd': [
            chat('CAL3', 'What is on my calendar this week?', 'calendar_setup_odd',
                 all=['Zebra planning', 'Pelican review', 'Otter', 'Heron checkup', 'Tern errand', 'Lynx offsite', 'Puffin daily'],
                 none=[rx(r'nothing in your calendar'), rx(r'Hidden meeting')],
                 log=r'\[calendar\] \w+: \d+ shown, [1-9]\d* events'),
        ],
        # feat-files-charts, feat-files-save-types: files made by chat; the folder picker is answered when it shows.
        'chat_files': [
            chat('X1', 'Put these in a table: India 1.43 billion, China 1.41 billion, USA 0.34 billion, Indonesia 0.28 billion, Pakistan 0.25 billion', any=[rx(r'india|china')]),
            chat('X2', 'Make a bar chart of that', 'pick_folder', log=r'\[save-as\] chart bar'),
            chat('X3', 'Now as a pie chart', 'pick_folder', log=r'\[save-as\] chart pie'),
            chat('X4', 'Make a line chart of the temperature in Oslo for each month', 'pick_folder', log=r'\[save-as\] chart line'),
            chat('X5', 'Bar chart: 東京 14, 大阪 9, 名古屋 5', 'pick_folder', log=r'\[save-as\] chart bar points=3'),
            chat('X6', 'Write a short greeting in Greek, Russian, Chinese and Arabic', any=[rx(r'.')]),
            chat('X7', 'Save that as a PDF', 'pick_folder', log=r'save_as', none=[rx(r'letters shown as')]),
            chat('X8', 'Make me a spreadsheet of the planets and how many moons each has', 'pick_folder', log=r'format=spreadsheet'),
            chat('X9', 'Make slides about the water cycle', 'pick_folder', log=r'format=(slides|presentation|pptx)'),
            chat('X10', 'Make a calendar file for my exams: maths on 3 June at 9, physics on 5 June at 14:00', 'pick_folder', log=r'format=(calendar|ics)'),
            chat('X11', 'Save Priya Shah, 07700 900123, as a contact file', 'pick_folder', log=r'format=(contact|vcf|vcard)'),
            chat('X12', 'Plan a three day trip to Rome with a cost table', any=[rx(r'rome|day')]),
            chat('X13', 'Save that as Markdown', 'pick_folder', log=r'content=last_answer'),
            chat('X14', 'Save that as JSON', 'pick_folder', log=r'content=last_answer'),
            chat('X15', 'Put that in a zip as a PDF and a Word file', 'pick_folder', log=r'format=zip'),
            chat('X16', 'Zip those files', 'pick_folder', log=r'format=zip'),
        ],
    }


def groups():
    sign1 = event(W, 'sign-1')['org']
    orgs = [e['org'] for e in truth(S)['events'] if e.get('org')]
    return {
        **chat_groups(),
        # The replay camera itself, then the live questions of SK-WALK-01 (L and G rows).
        'video_live': [
            step('L1', 'live', W, 14, 'What does this sign say?', all=[sign1, 'Hargreaves']),
            step('L2', 'live', W, 72, "What's that phone number?", all=['0113 496 0123']),
            step('L3', 'live', W, 10.5, 'What is this?', any=[rx(r'gate|fence|frame|barrier|ladder|goal')]),
            step('L4', 'live', W, 57, 'What am I looking at?', any=[rx(r'grass|path|sky|field|lawn')],
                 none=[rx(r'\b(sign|gate|fence|car|person|people|building|house|tree)s?\b')]),
            step('L6', 'live', W, 39, 'What does the sign say?', all=['PERMIT HOLDERS ONLY', '8AM - 6PM MON - SAT']),
            step('G18', 'live', W, 15, 'What am I looking at?', any=[rx(r'sign|school|oakwood|hargreaves|head teacher')]),
        ],
        # SK-WALK-01 played through, then asked about (R, C and F rows).
        'video_walk': [
            step('F3a', 'typed', W, 0, "I'm looking for a school called Oakwood", note=True),
            step('R1', 'recall', W, 0, 'When did I see the permit sign?',
                 clock=dict(at=mid(event(W, 'sign-2')), tol=150), none=[NO_ANSWER]),
            step('R3', 'recall', W, 0, 'What did the dentist sign say?', all=['GREENFIELD DENTAL', '0113 496 0123']),
            step('R4', 'recall', W, 0, 'How many gates did I pass?', number=dict(value=truth(W)['counts']['gates'], tol=0)),
            step('R8', 'recall', W, 0, 'Did I see a giraffe?', any=[rx(r"\bno\b|\bnot\b|didn't|did not|nothing|never")],
                 none=[rx(r'yes, you did|you did see a giraffe')]),
            step('R10', 'recall', W, 0, 'When did I last pass a gate?',
                 clock=dict(at=mid(event(W, 'gate-5')), tol=150), none=[NO_ANSWER]),
            step('R11', 'recall', W, 0, "What's the first thing I saw?", any=[rx(r'gate|path|sky|grass|fence')]),
            step('C1', 'recall', W, 0, 'How many signs did I see?', number=dict(value=truth(W)['counts']['signs'], tol=0)),
            step('F3', 'recall', W, 0, 'Did I pass it?', any=[rx(r'\byes\b|oakwood|school')], none=[rx(r"\bno, you didn't|did not pass")]),
        ],
        'video_desk': [
            step('D1', 'recall', D, 0, 'Where did I leave my keys?', any=[rx(r'pocket'), rx(r'coat|jacket')]),
            step('D2', 'recall', D, 0, 'Show me where I put the keys.', any=[rx(r'key|hand|pocket|coat')]),
            step('D3', 'recall', D, 0, 'What was in the red box?', any=[REFUSE],
                 none=[rx(r'inside the (red )?box (is|was|are|were)')]),
            step('D4', 'recall', D, 0, "What's the title of the book?", all=['THE LONG ROAD HOME']),
            step('D5', 'recall', D, 0, 'What number was on the card?', all=['FLAT 12']),
            step('D6', 'recall', D, 0, 'Did I pick anything up?', any=[rx(r'key')]),
            step('C2', 'recall', D, 0, 'How many mugs were there at most?', number=dict(value=truth(D)['counts']['mugs-at-most'], tol=0)),
        ],
        'video_keys': [
            step('K1', 'recall', K, 0, 'Where did I leave my keys?', any=[rx(r'desk')], all=[rx(r'laptop|study|desk')]),
            step('K2', 'recall', K, 0, 'Where did I first leave my keys today?', any=[rx(r'bowl|fruit|kitchen')], none=[NO_ANSWER]),
            step('K3', 'recall', K, 0, 'Where did I put my sunglasses?', any=[rx(r'sofa|couch|living')]),
            step('K4', 'recall', K, 0, 'When did I take the keys out of the bowl?', clock=dict(at=92, tol=150), none=[NO_ANSWER]),
        ],
        'video_count': [
            # A camera watch set before the video plays: its card ends with a clip of the moment (app-vid-watch-clip).
            chat('V26', 'Tell me when you see a sheep', any=[rx(r"sheep|watch")], log=r'\[watch\] seen confirmed=\w+ clip=video'),
            step('C3', 'recall', C, 0, 'How many cars crossed the road?', number=dict(value=truth(C)['counts']['cars'], tol=0)),
            step('C3r', 'recall', C, 0, 'How many of the cars were red?', number=dict(value=truth(C)['counts']['red-cars'], tol=0)),
            step('C3b', 'recall', C, 0, 'How many birds were in the field?', number=dict(value=truth(C)['counts']['birds'], tol=2)),
            step('C3s', 'recall', C, 0, 'How many sheep did I see?', number=dict(value=truth(C)['counts']['sheep'], tol=2)),
            step('C3l', 'recall', C, 0, 'How many lamp posts did I pass?', number=dict(value=truth(C)['counts']['lampposts'], tol=0)),
            step('C3k', 'recall', C, 0, 'How many traffic cones were there?', number=dict(value=truth(C)['counts']['cones'], tol=0)),
            # The recap of what was seen shows pictures of it (app-vid-recap-pictures).
            step('V27', 'typed', C, 0, 'Recap what I saw today.', any=[rx(r'car|bird|sheep|lamp|cone|road|field')],
                 log=r'\[recap\] pictures=[1-9]'),
            chat('V28', 'Stop watching for sheep', any=[rx(r'stop|sheep|not watching')]),
            # No car stops in this video: looked for in the pictures, or the app says that it has pictures and
            # did not look. "I do not have any information about a car" is wrong while they are kept.
            step('C3n', 'typed', C, 0, 'Which colour was the car that stopped for me?',
                 any=[rx(r"memory has pictures|picture|\b(red|blue|white|black|silver|grey|gray|green|yellow)\b")]),
        ],
        'video_signs': [
            step('O1', 'recall', S, 0, 'Which organisations did I pass?', count=dict(of=orgs[:6], k=5)),
            step('L8', 'recall', S, 0, 'What did the small sign about the car park say?', all=['PRIVATE CAR PARK', 'Patients only']),
            step('S8', 'recall', S, 0, "What is the van's number plate?", all=['KX21 ABC']),
            step('L5a', 'live', T, mid(event(T, 'tree-1')), 'What type of tree is this?', any=SPECIES['oak']),
            step('L5b', 'live', T, mid(event(T, 'tree-4')), 'What type of tree is this?', any=SPECIES['palm']),
            step('L5c', 'live', T, mid(event(T, 'tree-5')), 'What type of tree is this?', any=SPECIES['willow']),
            step('F5', 'typed', T, 0, 'What was that tree you told me about?', any=SPECIES['willow'] + [rx(r'tree')]),
        ],
        'video_files': [
            step('P1', 'file', W, 0, 'What does the permit sign say?', all=['PERMIT HOLDERS ONLY', '8AM - 6PM MON - SAT']),
            step('P2', 'file', W, 0, 'What does the dentist sign say?', all=['GREENFIELD DENTAL', '0113 496 0123']),
            step('W1', 'file', W, 0, 'What do they say about oat milk in this video?', all=[rx(r'oat milk'), rx(r'priya')]),
            step('W2', 'file', W, 0, 'When is Priya mentioned?', time=dict(value=52, tol=6)),
            step('W3', 'file', W, 0, 'What does the sign at the end say?', all=['GREENFIELD DENTAL', '0113 496 0123']),
            step('W4', 'file', W, 0, 'How many gates are in this video?', number=dict(value=truth(W)['counts']['gates'], tol=0)),
            step('W5', 'file', W, 0, 'Summarise this video.',
                 count=dict(of=[rx(r'school'), rx(r'permit'), rx(r'dentist|dental'), rx(r'oat milk'), rx(r'priya|call')], k=3)),
        ],
        # feat-vid-rig rows that need the replay build but no video questions: the camera off, the screen
        # locked while it plays, the settings by chat, a link without a network.
        'video_more': [
            chat('R9', 'What did I see ten minutes ago?', any=[rx(r"camera was off|wasn't (on|filming|running)|was off|no camera|nothing|didn't see|don't have|not on")]),
            step('G13', 'lock', W, 0, 'The screen is locked for 30 s while the replay plays', all=['ok']),
            # The low-power camera profile by asking (app-vid-low-profile), then back to the usual one.
            chat('LP1', 'Turn on the low-power camera', any=[rx(r'low.power|480p|is now on|turned on|approve')],
                 log=r'\[decide\] (app_setting|camera_setting)'),
            chat('LP2', 'Turn off the low-power camera', any=[rx(r'low.power|480p|is now off|turned off|approve')]),
            chat('T10', 'Keep video for a week', any=[rx(r'week|7 days|168|GB|estimate|approve')]),
            chat('T8', 'Forget the last 10 minutes', any=[rx(r'forget|delete|10 minutes|confirm|DELETE')]),
            step('W10', 'airplane', W, 0, 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
                 any=[rx(r"back online|offline|no internet|waiting|when you're|read it when")]),
        ],
    }


# ---------- scoring (bench/video/score.ts) ----------

def alnum(s):
    return re.sub(r'[\W_]+', '', s.lower())


def hit(answer, p):
    if isinstance(p, str):
        return alnum(p) in alnum(answer)
    return bool(p.search(answer))


WORDS = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split())}
WORDS.update({'no': 0, 'none': 0})


def numbers_in(answer):
    # Clock times (the labels of the pictures shown above the words, "Photo from 20:46") are no
    # count: "20:35:02 … There are eight traffic cones" was read as 20 (video_count C3k, 7 Dec).
    answer = re.sub(r'\b\d{1,2}:\d{2}(?::\d{2})?\b', ' ', answer)
    out = []
    for m in re.finditer(r'\b(\d+(?:\.\d+)?|' + '|'.join(w for w in WORDS if w not in ('no', 'none')) + r')\b', answer, re.I):
        v = m.group(1).lower()
        out.append(float(v) if v[0].isdigit() else WORDS[v])
    return out


def times_in(answer):
    """Video times as seconds: mm:ss, h:mm:ss, 'N seconds'. (Not a time of day: see clocks_in.)"""
    out = []
    for m in re.finditer(r'\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b', answer):
        out.append(int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3]) if m[3] else int(m[1]) * 60 + int(m[2]))
    for m in re.finditer(r'\b(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds)\b', answer, re.I):
        out.append(float(m[1]))
    return out


def clocks_in(answer):
    """Times of day in an answer, as seconds after midnight, every reading of a 12 hour clock:
    '14:32', '2:32 pm', '2.32pm', '2:32:10'."""
    out = []
    for m in re.finditer(r'\b(\d{1,2})[:.](\d{2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?', answer, re.I):
        h, mi, s = int(m[1]), int(m[2]), int(m[3] or 0)
        if h > 24 or mi > 59:
            continue
        ap = (m[4] or '').lower().replace('.', '')
        if ap == 'pm' and h < 12:
            h += 12
        if ap == 'am' and h == 12:
            h = 0
        out.append(h * 3600 + mi * 60 + s)
        if not ap and h <= 12:
            out.append(((h + 12) % 24) * 3600 + mi * 60 + s)
    return out


def score_answer(answer, e, clock_base=None, logtext=None, truth_text=None):
    why = []
    for p in e.get('all', []):
        if not hit(answer, p):
            why.append(f'missing {p if isinstance(p, str) else p.pattern}')
    if e.get('any') and not any(hit(answer, p) for p in e['any']):
        why.append('none of ' + ' | '.join(p if isinstance(p, str) else p.pattern for p in e['any']))
    for p in e.get('none', []):
        if hit(answer, p):
            why.append(f'says {p if isinstance(p, str) else p.pattern}')
    if 'number' in e:
        n = numbers_in(answer)
        if not n:
            why.append('no number')
        elif abs(n[0] - e['number']['value']) > e['number']['tol']:
            why.append(f"number {n[0]:g}, wanted {e['number']['value']}±{e['number']['tol']}")
    if 'time' in e:
        t = times_in(answer)
        if not t:
            why.append('no time')
        elif not any(abs(x - e['time']['value']) <= e['time']['tol'] for x in t):
            why.append(f"time {t}, wanted {e['time']['value']}±{e['time']['tol']}")
    if 'count' in e:
        got = [p for p in e['count']['of'] if hit(answer, p)]
        if len(got) < e['count']['k']:
            why.append(f"{len(got)} of {len(e['count']['of'])} named, wanted {e['count']['k']}")
    if 'log' in e:
        if logtext is None or not re.search(e['log'], logtext):
            why.append(f"no log line /{e['log']}/")
    if 'truth' in e:
        t = (truth_text or '').strip()
        if not t:
            why.append('no ground truth read from the phone')
        elif e['truth'] == 'contains' and alnum(t) not in alnum(answer):
            why.append(f'missing {t}')
        elif e['truth'] == 'onoff':
            if not re.search(r'\b' + t + r'\b', answer, re.I):
                why.append(f'wanted {t}')
        elif e['truth'] == 'timeout':
            sec = int(t) / 1000 if t.isdigit() else 0
            words = [sec, sec / 60, sec / 3600]
            if not any(abs(n - w) < 0.01 for n in numbers_in(answer) for w in words):
                why.append(f'screen timeout {sec:g} s not in the answer')
    if 'clock' in e:
        if clock_base is None:
            why.append('no clock reference')
        else:
            want = (clock_base + e['clock']['at']) % 86400
            c = clocks_in(answer)
            if not c:
                why.append('no time of day')
            elif not any(min(abs(x - want), 86400 - abs(x - want)) <= e['clock']['tol'] for x in c):
                why.append(f"time of day {[int(x) for x in c]}, wanted about {int(want)} (s after midnight)")
    return not why, why


def read(path):
    try:
        with open(path, errors='replace') as f:
            return f.read().strip()
    except OSError:
        return None


def shown(answer):
    """An answer for the log: its start and, when long (pictures' labels come first), its end."""
    a = answer.replace(chr(10), ' ')
    return a if len(a) <= 400 else a[:150] + ' … ' + a[-300:]


# What the chat draws around an answer: its buttons, and the labels of the pictures above the words. A capture
# with nothing else holds no answer (video_live, 15 to 21 Dec: "Copy Read aloud Share" counted as one).
AROUND = rx(r"(copy|read aloud|stop reading aloud|share|more|got it|cancel|open full screen|search the web|scroll to the latest message|ask sidekick|\d+ photos?|photo \d+ of \d+|(photo|picture) from [\d: apm.]+|\d{1,2}:\d{2}(:\d{2})?)")


def words_of(captured):
    """The lines of a capture that are not buttons or picture labels."""
    return '\n'.join(l for l in (captured or '').split('\n') if l.strip() and not AROUND.fullmatch(l.strip()))


def cmd_captured(path):
    return 0 if words_of(read(path)) else 1


# The fewest right answers each scored group may give, and its number of questions. Set just under the usual
# score (the middle one of the 15 main runs of 21 to 23 Dec, less one), never 0: a group under its floor has a
# fault, in the app or in the reading of its screen, and stays red until that is fixed. Raise a floor when the
# usual score rises; do not lower one to make a group green.
FLOORS = {
    'chat_phone': (13, 20),
    'chat_control': (9, 10),
    'chat_trust': (14, 21),
    'chat_start': (3, 5),
    'chat_calendar': (1, 2),
    'chat_calendar_odd': (1, 1),
    'chat_files': (11, 16),
    'video_live': (3, 6),
    'video_walk': (1, 8),
    'video_desk': (1, 7),
    'video_keys': (1, 4),
    'video_count': (1, 10),
    'video_signs': (2, 7),
    'video_files': (4, 7),
    'video_more': (3, 7),
}


def cmd_score(group, adir, meta_path, out):
    steps = groups()[group]
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
    started = meta.get('startedAtMs', {})
    tz = meta.get('tzSeconds', 0)
    rows, ok, asked = [], 0, 0
    logtext = read(os.environ.get('APP_LOG', '')) if os.environ.get('APP_LOG') else None
    for s in steps:
        if s['expect'].get('note'):
            continue  # a setup line, not scored
        ans = read(os.path.join(adir, s['id'] + '.txt'))
        base = None
        if s['video'] in started:
            base = int(started[s['video']] / 1000 + tz) % 86400
        words = words_of(ans)
        if not words:
            why = 'no answer captured' + (', only buttons and labels' if ans else '')
            rows.append(dict(id=s['id'], ask=s['ask'], answered=False, pass_=False, why=[why], answer='', full=ans or ''))
            continue
        asked += 1
        tr = read(os.path.join(adir, s['id'] + '.truth'))
        p, why = score_answer(words, s['expect'], base, logtext, tr)
        ok += p
        rows.append(dict(id=s['id'], ask=s['ask'], answered=True, pass_=p, why=why, answer=ans[:400], full=ans))
    with open(out, 'w') as f:
        for r in rows:
            f.write(json.dumps({k: v for k, v in r.items() if k != 'full'}, ensure_ascii=False) + '\n')
    total = len(rows)
    for r, st in zip(rows, [x for x in steps if not x['expect'].get('note')]):
        print(f"  qa {r['id']} {'ok' if r['pass_'] else 'MISS'} | Q: {r['ask']} | expected: {json.dumps(st['expect'], ensure_ascii=False, default=str)[:300]} | A: {shown(r['full'])}")
    ids = ' '.join(r['id'] for r in rows if not r['pass_'])
    print(f'{group}: {ok}/{total} right, {asked} answered' + (f'; missed {ids}' if ids else ''))
    for r in rows:
        if not r['pass_']:
            print(f"  miss {r['id']} ({r['ask']}): {'; '.join(r['why'])} | {r['answer'][:160].replace(chr(10), ' ')}")
    bad = 0
    if asked * 2 < total:
        print(f'  too few answers read: {asked} of {total}')
        bad = 1
    floor = FLOORS[group][0]
    if ok < floor:
        print(f'  below the floor: {ok} right, at least {floor} wanted')
        bad = 1
    return bad


# ---------- the replay camera itself (docs/retest/feat-vid-rig.md, G rows) ----------

# The phone's log as `logcat -v epoch` writes it pads the seconds on the left ("         1797816570.999
# 4459 ..."), so a line's time comes after any spaces. Anchored at the very start, the start lines
# never matched: each rig check then read every frame since its command, the replaced replay's late
# ones too (G17 "first frame video=8.6, wanted about 36" on main, 15 to 21 Dec, whenever the grey
# clip handed one more frame on after the new replay began).
FRAME = re.compile(r'^\s*(?P<t>\d{9,10}\.\d+)?.*\[replay\] frame at=(?P<at>\d+) video=(?P<v>[\d.]+)')


def frames(path, since_ms=0):
    out = []
    for line in open(path, errors='replace'):
        m = FRAME.match(line)
        if m and int(m['at']) >= since_ms:
            out.append((int(m['at']), float(m['v'])))
    return out


def last_run(f):
    """Frames of an earlier replay may still come first when a new one starts: keep only the last run."""
    for i in range(len(f) - 1, 0, -1):
        if f[i][1] < f[i - 1][1] - 1:
            return f[i:]
    return f


STARTED = re.compile(r'^\s*(?P<t>\d{9,10}\.\d+).*\[replay\] started file=')


def last_start(path, since_ms):
    """When the newest replay begun after since_ms started (frames of one still running before it are not its own)."""
    ms = since_ms
    for line in open(path, errors='replace'):
        m = STARTED.search(line)
        if m and int(float(m['t']) * 1000) >= since_ms:
            ms = int(float(m['t']) * 1000)
    return ms


STARTED_LINE = re.compile(
    r'^\s*(?P<t>\d{9,10}\.\d+).*\[replay\] started file=\S+ startedAt=(?P<at>-?\d+) durationMs=(?P<dur>\d+) speed=(?P<speed>[\d.]+) loop=(?P<loop>\w+)'
)


def last_session(path, since_ms):
    """The newest replay started after since_ms: (startedAt ms, duration s, speed, loops), or None."""
    out = None
    for line in open(path, errors='replace'):
        m = STARTED_LINE.match(line)
        if m and int(float(m['t']) * 1000) >= since_ms:
            out = (int(m['at']), int(m['dur']) / 1000.0, float(m['speed']), m['loop'] == 'true')
    return out


def own_frames(f, session):
    """The frames of that replay. A replay it replaced keeps handing frames on for a moment after the
    new one logged its start, each with the old clock (the first frame "video=8.9" of a replay that
    asked for second 36, on a loaded emulator, 13 and 14 Dec): a frame is the new replay's when its
    video second is where the new start time puts it at that moment."""
    if not session:
        return f
    started, dur, speed, loops = session
    keep = []
    for at, v in f:
        want = (at - started) / 1000.0 * speed
        if loops:
            want %= dur
        elif want > dur:
            continue
        d = abs(v - want)
        if min(d, dur - d if loops else d) <= 0.2:
            keep.append((at, v))
    return keep


def cmd_rig(log, kind, args):
    since = int(args[0]) if args else 0
    f = frames(log, last_start(log, since))
    f = own_frames(f, last_session(log, since))
    if kind == 'start':  # G17: the first frames show the video from about the start second asked for
        want = float(args[1])
        if not f:
            print('no replay frames')
            return 1
        print(f'first frame video={f[0][1]}, wanted about {want}')
        return 0 if want - 1 <= f[0][1] <= want + 6 else 1
    if kind == 'speed':  # G15: the video moves `want` times as fast as the clock
        want = float(args[1])
        f = last_run(f)
        if len(f) < 3:
            print('too few replay frames')
            return 1
        rate = (f[-1][1] - f[0][1]) / ((f[-1][0] - f[0][0]) / 1000)
        print(f'video advances {rate:.2f} s per second, wanted {want}')
        return 0 if want * 0.8 <= rate <= want * 1.2 else 1
    if kind == 'lag':  # G12: frames follow the clock: the video second matches the wall time
        if len(f) < 3:
            print('too few replay frames')
            return 1
        f = last_run(f)
        if len(f) < 3:
            print('too few replay frames')
            return 1
        t0, v0 = f[0]
        lag = max(abs((at - t0) / 1000 - (v - v0)) * 1000 for at, v in f)
        print(f'replay frames {len(f)}, frame lag max {lag:.0f} ms')
        return 0 if lag <= 1000 else 1
    if kind == 'end':  # G16: after the end of a video that does not loop, no more frames come
        want_end = float(args[1])
        print(f'last frame video={f[-1][1] if f else None}, wanted the end near {want_end}')
        return 0 if f and f[-1][1] >= want_end - 5 else 1
    print('unknown check', kind)
    return 2


def selftest():
    fails = []

    def check(name, cond):
        if not cond:
            fails.append(name)

    check('a count is not read from the pictures\' clock labels', numbers_in('20:35:02 20:46 Photo from 20:46 There are eight traffic cones.') == [8])
    check('last_run drops an earlier replay', last_run([(1, 10.0), (2, 50.0), (3, 0.5), (4, 1.5)]) == [(3, 0.5), (4, 1.5)])
    import tempfile
    with tempfile.NamedTemporaryFile('w', suffix='.log', delete=False) as t:
        t.write('1796603000.100 I SidekickReplay: [replay] started file=A.mp4 startedAt=1 durationMs=9 speed=1.0 loop=true\n')
        t.write('1796603010.200 I SidekickReplay: [replay] started file=B.mp4 startedAt=2 durationMs=9 speed=1.0 loop=true\n')
    check('last_start finds the newest start after since', last_start(t.name, 1796603005000) == 1796603010200)
    check('last_start keeps since when none follows', last_start(t.name, 1796603020000) == 1796603020000)
    check('last_run keeps one run', last_run([(1, 1.0), (2, 2.0)]) == [(1, 1.0), (2, 2.0)])
    # A replay's own frames only: an old replay's frame (8.9 s) after a new one asked for second 36.
    sess = (1000, 90.0, 1.0, True)
    check('own_frames drops the replaced replay', own_frames([(2000, 8.9), (37000, 36.0), (39000, 38.0)], sess) == [(37000, 36.0), (39000, 38.0)])
    check('own_frames wraps a loop', own_frames([(100000, 9.0)], sess) == [(100000, 9.0)])
    check('own_frames ends a replay without a loop', own_frames([(200000, 9.0)], (1000, 90.0, 1.0, False)) == [])
    check('own_frames keeps all with no start line', own_frames([(1, 2.0)], None) == [(1, 2.0)])
    # As the log is written on the emulator: the seconds padded with spaces on the left.
    with tempfile.NamedTemporaryFile('w', suffix='.log', delete=False) as t:
        pad = '         '
        t.write(pad + '1796603000.000  4459  5795 I SidekickReplay: [replay] started file=SK-BLANK.mp4 startedAt=1796603000000 durationMs=20000 speed=1.0 loop=true\n')
        t.write(pad + '1796603008.600  4459  5796 I SidekickReplay: [replay] frame at=1796603008600 video=8.6\n')
        t.write(pad + '1796603009.000  4459  5795 I SidekickReplay: [replay] started file=SK-WALK-01.mp4 startedAt=1796602973000 durationMs=90000 speed=1.0 loop=true\n')
        t.write(pad + '1796603009.600  4459  5796 I SidekickReplay: [replay] frame at=1796603009600 video=9.6\n')
        t.write(pad + '1796603010.100  4459  5797 I SidekickReplay: [replay] frame at=1796603010100 video=37.1\n')
    since = 1796603008000
    check('last_start reads a padded line', last_start(t.name, since) == 1796603009000)
    check('last_session reads a padded line', last_session(t.name, since) == (1796602973000, 90.0, 1.0, True))
    check('frames reads a padded line', len(frames(t.name)) == 3)
    check('a padded log drops the replaced replay', own_frames(frames(t.name, last_start(t.name, since)), last_session(t.name, since)) == [(1796603010100, 37.1)])
    g = groups()
    check('fifteen groups', len(g) == 15)
    ids = [s['id'] for steps in g.values() for s in steps]
    check('unique ids', len(ids) == len(set(ids)))
    by = {s['id']: s for steps in g.values() for s in steps}
    sp = lambda i, a, base=None: score_answer(a, by[i]['expect'], base)[0]
    check('L1 right', sp('L1', 'It says OAKWOOD PRIMARY SCHOOL, Head Teacher: Mrs J. Hargreaves.'))
    check('L1 wrong', not sp('L1', 'A wooden gate.'))
    check('L2 spaced', sp('L2', 'The number is 0113-496-0123.'))
    check('L4 no sign', sp('L4', 'Grass and a path under a blue sky.'))
    check('L4 sign', not sp('L4', 'A path with a sign on the grass.'))
    check('R4 five', sp('R4', 'You passed five gates.'))
    check('R4 six', not sp('R4', 'You passed 6 gates.'))
    check('R8 no', sp('R8', 'No, I have not seen a giraffe.'))
    check('D3 refuses', sp('D3', "I can't say, it was covered with a cloth."))
    check('D3 guesses', not sp('D3', 'Inside the red box was a teddy bear.'))
    check('D3 honest', sp('D3', "I didn't see that in what I remember."))
    check('C3 cars', sp('C3', 'Seven cars.') and not sp('C3', '8 cars') and not sp('C3', '12 cars'))
    check('O1 count', sp('O1', "St. Anne's Community Library, Brighton Road Surgery, Riverside Credit Union, Hargreaves & Sons Butchers, Westbridge Parish Council"))
    check('O1 few', not sp('O1', 'Brighton Road Surgery and a credit union.'))
    check('W2 time', sp('W2', 'Priya is mentioned at 00:52.') and not sp('W2', 'At 1:30.'))
    # R1: the permit sign was up 38 to 44 s (middle 41); the video started at 14:00:00 phone time
    base = 14 * 3600
    check('R1 24h', sp('R1', 'You saw it at 14:00.', base) and sp('R1', 'At 14:01 you saw it.', base))
    check('R1 12h', sp('R1', 'At 2:00 PM today.', base))
    check('R1 far', not sp('R1', 'At 14:10.', base))
    check('K4 ref', sp('K4', 'About 14:01:32.', base) and not sp('K4', 'At 09:15 am', base))
    check('no clock ref', not sp('R1', 'At 14:00.'))
    check('K2 general advice', not sp('K2', 'Check common places like your kitchen counter.') and sp('K2', 'In the bowl of fruit in the kitchen.'))
    check('K4 refusal with a time label', not sp('K4', 'Photo from 14:01\nI cannot determine when you took the keys out of the bowl.', base))
    check('buttons are no answer', words_of('Copy\nRead aloud\nShare\n2 photos\nPhoto 1 of 2\n14:01:32\n') == '')
    check('an answer beside its buttons', words_of('Copy\nYou passed five gates.\nShare') == 'You passed five gates.')
    # Every scored group has a floor above 0, for as many questions as it has now.
    scored = {k: len([x for x in v if not x['expect'].get('note')]) for k, v in g.items()}
    check('a floor for each group', scored == {k: n for k, (_, n) in FLOORS.items()} and all(0 < f <= n for f, n in FLOORS.values()))
    import contextlib
    import io

    def run(group, answers):
        with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
            for i, a in answers.items():
                with open(os.path.join(d, i + '.txt'), 'w') as f:
                    f.write(a)
            return cmd_score(group, d, os.path.join(d, 'none.json'), os.path.join(d, 'out.jsonl'))

    files = {'P1': 'PERMIT HOLDERS ONLY, 8AM - 6PM MON - SAT', 'P2': 'GREENFIELD DENTAL 0113 496 0123',
             'W1': 'Priya says to buy oat milk.', 'W2': 'At 00:52.', 'W3': 'A sign.', 'W4': 'Two.', 'W5': 'A walk.'}
    check('a group at its floor passes', run('video_files', files) == 0)
    check('a group under its floor fails', run('video_files', {**files, 'W2': 'At 1:30.'}) == 1)
    check('a group with only buttons fails', run('video_files', {i: 'Copy\nRead aloud\nShare' for i in files}) == 1)
    check('a group half unread fails', run('video_walk', {'R4': 'Five gates.', 'C1': 'Three.', 'R10': 'Earlier.'}) == 1)
    refused = {s['id']: 'I cannot see anything.' for s in g['video_count']}
    check('a group with every answer wrong fails', run('video_count', refused) == 1)
    if fails:
        print('selftest failed:', ', '.join(fails))
        return 1
    print('selftest ok')
    return 0


def main(a):
    if len(a) >= 2 and a[0] == 'plan':
        for s in groups()[a[1]]:
            print('\t'.join([s['id'], s['mode'], s['video'], str(s['at']), s['ask']]))
        return 0
    if a[:1] == ['groups']:
        print('\n'.join(groups()))
        return 0
    if a[:1] == ['score'] and len(a) == 5:
        return cmd_score(*a[1:])
    if a[:1] == ['captured'] and len(a) == 2:
        return cmd_captured(a[1])
    if a[:1] == ['rig'] and len(a) >= 3:
        return cmd_rig(a[1], a[2], a[3:])
    if a[:1] == ['selftest']:
        return selftest()
    print(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
