/**
 * Memory quality (found in real use on the phone): commands and empty values suggested as facts,
 * relative days stored as said, names guessed without anything said, a TV's voices kept as people.
 */
import {
  type HeardLine,
  kindPrompt,
  markBroadcast,
  notePrompt,
  parseKind,
  peopleIn,
  tookTurnsWithOwner,
  voicesHeardAs,
  withSomeone,
} from '@/memory/conversation-note-logic';
import {
  addsNothing,
  contradicts,
  factPrompt,
  hasNoValue,
  isStaleSuggestion,
  newFacts,
  notFactCheckPrompt,
  parseFacts,
  parseSensitive,
  saidAt,
  unmarked,
} from '@/memory/fact-extraction';
import {
  parseFollowups,
  relativeDay,
  titleWithoutDay,
  withRealDates,
} from '@/memory/followup-logic';
import { addEvidence, AUTO_NAME_AT, CONTEXT_WEIGHT } from '@/memory/names';
import {
  BROADCAST_LABEL,
  broadcastSummary,
  requestFollowup,
  speakerLabel,
  splitBroadcast,
} from '@/memory/people-logic';

// Sunday 29 November 2026, 16:30 local time.
const SAID = new Date(2026, 10, 29, 16, 30);

describe('A. facts: commands, empty values, what is already saved', () => {
  it('tells the model which lines were said to the assistant, and that requests are not facts', () => {
    const p = factPrompt([
      { text: 'resume the camera', toAssistant: true },
      { text: 'my locker code is 4512' },
    ]);
    expect(p).toContain('- (to my assistant) resume the camera');
    expect(p).toContain('- my locker code is 4512');
    expect(p).toMatch(/request, a command or a question is not a fact/);
    expect(p).toMatch(/never write that something is unknown/);
  });

  it('asks the model separately which suggestions are not facts, and drops those', () => {
    const facts = ['My preference is to resume the camera.', 'My locker code is 4512.'];
    const p = notFactCheckPrompt(facts, [
      { text: 'resume the camera', toAssistant: true },
      { text: 'my locker code is 4512' },
    ]);
    expect(p).toContain('1. My preference is to resume the camera.');
    expect(p).toContain('2. My locker code is 4512.');
    expect(p).toContain('- (to my assistant) resume the camera');
    expect(unmarked(facts, parseSensitive('1', facts.length))).toEqual(['My locker code is 4512.']);
    expect(unmarked(facts, parseSensitive('NONE', facts.length))).toEqual(facts);
    // An unclear reply suggests nothing (better to lose a suggestion than to show junk).
    expect(unmarked(facts, parseSensitive('I am not sure.', facts.length))).toEqual([]);
  });

  it('never suggests a fact with no value', () => {
    for (const f of [
      'My code is unknown.',
      'My code is not known',
      'My birthday is not specified.',
      'My door code is N/A',
      'My address is currently unknown.',
      'My appointment time is to be confirmed',
      'My code is ?',
    ])
      expect(hasNoValue(f)).toBe(true);
    for (const f of [
      'My code is 4512.',
      'My favourite pizza is margherita.',
      'My sister is Tilda.',
      'My dog is not allowed chocolate.',
    ])
      expect(hasNoValue(f)).toBe(false);
    expect(parseFacts('My code is unknown.\nMy code is 4512.', ['my code is 4512'])).toEqual([
      'My code is 4512.',
    ]);
    // One stored by an older version is dropped from the list too.
    expect(isStaleSuggestion('My code is unknown.')).toBe(true);
  });

  it('skips what a saved or suggested fact already says', () => {
    expect(addsNothing('My locker code is 4512.', 'My gym locker code is 4512')).toBe(true);
    expect(addsNothing('My gym locker code is 4512.', 'My locker code is 4512')).toBe(false);
    const known = [
      { text: 'My gym locker code is 4512', status: 'saved' },
      { text: 'My favourite pizza is margherita.', status: 'suggested' },
    ];
    expect(
      newFacts(
        [
          'My locker code is 4512.',
          'My favourite pizza is Margherita.',
          'My sister is Tilda.',
          'My sister is Tilda.',
        ],
        known,
      ),
    ).toEqual(['My sister is Tilda.']);
  });

  it('skips what goes against a fact the owner saved', () => {
    expect(contradicts('My code is 9921.', 'My code is 4512')).toBe(true);
    expect(contradicts('My code is unknown.', 'My code is 4512')).toBe(true);
    // About something else, or the same value with more detail: not a contradiction.
    expect(contradicts("My sister's birthday is 3 May.", 'My birthday is 9 June')).toBe(false);
    expect(contradicts('My code is 4512 at the gym.', 'My code is 4512')).toBe(false);
    // A plan with a date is a new plan.
    expect(
      contradicts(
        'My appointment is on Monday 30 November 2026 at 09:00.',
        'My appointment is on Friday 6 November 2026 at 14:00',
        SAID,
      ),
    ).toBe(false);
    const saved = [{ text: 'My code is 4512', status: 'saved' }];
    expect(newFacts(['My code is unknown.', 'My code is 9921.'], saved)).toEqual([]);
    // Only a saved fact wins: two suggestions that differ are both shown.
    expect(
      newFacts(['My code is 9921.'], [{ text: 'My code is 4512', status: 'suggested' }]),
    ).toEqual(['My code is 9921.']);
  });

  it('finds when the line a fact came from was said', () => {
    const lines = [
      { text: 'my locker code is 4512', at: 100 },
      { text: 'my appointment is tomorrow at 9', at: 200 },
    ];
    expect(saidAt('My appointment is tomorrow at 9.', lines)).toBe(200);
    expect(saidAt('My locker code is 4512.', lines)).toBe(100);
    expect(saidAt('Nothing in common.', lines)).toBeUndefined();
  });
});

describe('B. relative days become real dates, from when they were said', () => {
  it('rewrites a relative day in a fact', () => {
    expect(withRealDates('My appointment is tomorrow at 9', SAID)).toBe(
      'My appointment is on Monday 30 November 2026 at 09:00',
    );
    expect(withRealDates('My dentist appointment is on Friday at 2pm.', SAID)).toBe(
      'My dentist appointment is on Friday 4 December 2026 at 14:00.',
    );
    expect(withRealDates('I have to hand in the form by Friday', SAID)).toBe(
      'I have to hand in the form by Friday 4 December 2026',
    );
    expect(withRealDates('Tomorrow I fly to Rome', SAID)).toBe(
      'On Monday 30 November 2026 I fly to Rome',
    );
    expect(withRealDates('My trip to Rome is in two weeks', SAID)).toBe(
      'My trip to Rome is on Sunday 13 December 2026',
    );
    expect(withRealDates('My sister visits next week', SAID)).toBe(
      'My sister visits in the week of Monday 30 November 2026',
    );
  });

  it('counts from when it was said, not from when it is saved', () => {
    const later = new Date(2026, 11, 3, 8, 0);
    expect(withRealDates('My appointment is tomorrow at 9', later)).toBe(
      'My appointment is on Friday 4 December 2026 at 09:00',
    );
  });

  it('leaves calendar dates, habits, bare times and dated text alone', () => {
    for (const t of [
      "My sister's birthday is on the 3rd of May",
      'My anniversary is 14 February',
      'I go to the gym on Mondays',
      'My class is every Tuesday at 6',
      'My alarm is at 7',
      'I live at 14 Elm Street',
      'I like coffee in the morning',
      'My locker code is 4512',
      'My appointment is on Monday 30 November 2026 at 09:00',
    ])
      expect(withRealDates(t, SAID)).toBe(t);
    // Saving again later changes nothing.
    const once = withRealDates('My appointment is tomorrow at 9', SAID);
    expect(withRealDates(once, new Date(2027, 0, 5))).toBe(once);
  });

  it('knows a relative day by reading it from other days, not from a word list', () => {
    expect(relativeDay('tomorrow at 9', SAID)?.at).toBe(new Date(2026, 10, 30, 9, 0).getTime());
    expect(relativeDay('in 3 days', SAID)?.at).toBe(new Date(2026, 11, 2, 9, 0).getTime());
    expect(relativeDay('3rd of May', SAID)).toBeNull();
    expect(relativeDay('at 9', SAID)).toBeNull();
    expect(relativeDay('in an hour', SAID)).toBeNull();
  });

  it('keeps the day of a to-do as its date, not as a word in the title', () => {
    const at = SAID.getTime();
    const out = parseFollowups(
      '1 | todo | Call mum tomorrow | -\n2 | event | Dentist appointment tomorrow | tomorrow at 9',
      [
        { at, id: 1, text: 'I need to call mum tomorrow' },
        { at, id: 2, text: 'my dentist appointment is tomorrow at 9' },
      ],
    );
    expect(out.map((f) => f.title)).toEqual(['Call mum', 'Dentist appointment']);
    expect(out[0].dueAt).toBe(new Date(2026, 10, 30, 9, 0).getTime());
    expect(out[0].allDay).toBe(true);
    expect(out[0].whenText).toBe('tomorrow');
    expect(out[1].dueAt).toBe(new Date(2026, 10, 30, 9, 0).getTime());
    expect(out[1].allDay).toBe(false);
    // Titles whose time words are not a relative day keep them.
    expect(titleWithoutDay('Morning run', SAID)).toBeNull();
    expect(titleWithoutDay('Meeting at 3', SAID)).toBeNull();
    expect(requestFollowup({ name: 'Sam', task: 'send the report by Friday' }, SAID).title).toBe(
      'Send the report',
    );
  });
});

describe('C. names need something said', () => {
  it("never applies a name from the model's readings alone", () => {
    let s = { name: null as string | null, count: 0 };
    const first = addEvidence(s, 'Chase', CONTEXT_WEIGHT, true)!;
    expect(first.apply).toBe(false);
    s = first;
    // The same reading in a second and third conversation adds nothing.
    expect(addEvidence(s, 'Chase', CONTEXT_WEIGHT, true)).toBeNull();
    expect(s.count).toBeLessThan(AUTO_NAME_AT);
    // A spoken cue ("thanks, Chase") on top of a reading applies it.
    expect(addEvidence(s, 'Chase', 1)!.apply).toBe(true);
    // A cue first, then a reading: also one spoken cue, applied.
    expect(addEvidence({ name: 'Sam', count: 1 }, 'Sam', CONTEXT_WEIGHT, true)!.apply).toBe(true);
  });
});

describe('C. a TV or radio playing is not people', () => {
  const T0 = SAID.getTime();
  const line = (
    i: number,
    speakerId: number | null,
    text: string,
    over: Partial<HeardLine> = {},
  ): HeardLine => ({
    id: i,
    at: T0 + i * 6000,
    text,
    who: speakerId === 0 ? 'Me' : speakerId == null ? 'Someone' : `Person ${speakerId}`,
    isOwner: speakerId === 0,
    speakerId: speakerId === 0 ? 100 : speakerId,
    ...over,
  });
  const conv = (lines: HeardLine[]) => ({
    from: lines[0].at,
    to: lines[lines.length - 1].at,
    lines,
  });
  /** A football broadcast in the room; the owner says nothing. */
  const tv = conv([
    line(0, 1, 'And he plays it wide to the left back, who has acres of space.'),
    line(1, 2, 'He has been their best player this half, no question.'),
    line(2, 1, 'Cross comes in, headed away, and it falls to the edge of the box.'),
    line(3, null, 'Oh!'),
    line(4, 2, 'He has to do better from there, he really does.'),
    line(5, 3, 'Welcome back. Still goalless here with ten minutes to play.'),
  ]);
  /** A chat with a friend. */
  const chat = conv([
    line(0, 0, 'Did you get the tickets in the end?'),
    line(1, 4, 'I did, two for Saturday.'),
    line(2, 0, 'Brilliant. What do I owe you?'),
    line(3, 4, 'Call it twenty.'),
  ]);

  it('asks the model what the talk is, in the note and on its own', () => {
    expect(notePrompt(chat)).toMatch(/Kind: conversation if .* or broadcast if/);
    expect(kindPrompt(tv)).toMatch(/Kind: conversation if .* or broadcast if/);
    expect(kindPrompt(tv)).toContain('Person 1: And he plays it wide');
  });

  it("reads the model's Kind line", () => {
    expect(parseKind('Kind: broadcast\nTopics: football')).toBe('broadcast');
    expect(parseKind('**Kind:** Broadcast (TV commentary)')).toBe('broadcast');
    expect(parseKind('Kind: conversation\nTopics: tickets')).toBe('conversation');
    // Missing, or the prompt echoed back: no judgement, nothing changes.
    expect(parseKind('Topics: football')).toBeNull();
    expect(parseKind('Kind: conversation or broadcast')).toBeNull();
  });

  it('counts who took turns with the owner', () => {
    expect([...tookTurnsWithOwner(tv.lines)]).toEqual([]);
    expect([...tookTurnsWithOwner(chat.lines)]).toEqual([4]);
    // One shout at the screen is not an exchange: nobody answered the owner and was answered.
    const shout = conv([...tv.lines.slice(0, 3), line(3, 0, 'Come on, ref!')]);
    expect([...tookTurnsWithOwner(shout.lines)]).toEqual([]);
    // Lines far apart are not an exchange.
    const slow = conv(chat.lines.map((l, i) => ({ ...l, at: T0 + i * 60_000 })));
    expect([...tookTurnsWithOwner(slow.lines)]).toEqual([]);
  });

  it('makes broadcast voices only when the model and the turn count agree', () => {
    expect(voicesHeardAs(tv, 'broadcast')).toEqual({ broadcast: [1, 2, 3], met: [] });
    // The model calls a real chat a broadcast: the friend took turns with the owner, so stays.
    expect(voicesHeardAs(chat, 'broadcast')).toEqual({ broadcast: [], met: [] });
    // A conversation confirms the people in it who took turns with the owner.
    expect(voicesHeardAs(chat, 'conversation')).toEqual({ broadcast: [], met: [4] });
    // A TV the model took for people: nobody is confirmed, nobody is hidden.
    expect(voicesHeardAs(tv, 'conversation')).toEqual({ broadcast: [], met: [] });
    // A friend talking over the TV: only the TV voices go.
    const mixed = conv([
      ...tv.lines,
      ...chat.lines.map((l, i) => ({ ...l, at: tv.to + i * 5000 })),
    ]);
    expect(voicesHeardAs(mixed, 'broadcast')).toEqual({ broadcast: [1, 2, 3], met: [] });
  });

  it('leaves nobody in a broadcast, so it gets no note', () => {
    expect(withSomeone(tv)).toBe(true); // not known yet
    const known = markBroadcast(tv, [1, 2, 3]);
    expect(withSomeone(known)).toBe(false);
    expect(peopleIn(known.lines)).toEqual(['Someone']);
    // A voice heard later that is not known as a broadcast voice is someone again.
    expect(withSomeone(conv([...known.lines, line(6, 9, 'Hello, is anyone home?')]))).toBe(true);
    // An unknown voice in a real chat still counts as someone.
    expect(withSomeone(conv([line(0, 0, 'Hi'), line(1, null, 'Hello')]))).toBe(true);
    expect(withSomeone(conv([line(0, 0, 'Note to self'), line(1, 0, 'buy milk')]))).toBe(false);
  });

  it('shows a broadcast voice as "TV or radio" and keeps it out of the People list', () => {
    const voice = { id: 7, name: null, isOwner: false, labelNo: 12, description: 'commentator' };
    expect(speakerLabel(voice)).toBe('Person (commentator)');
    expect(speakerLabel({ ...voice, broadcast: true })).toBe(BROADCAST_LABEL);
    // A name the user gave wins.
    expect(speakerLabel({ ...voice, name: 'Dad', broadcast: true })).toBe('Dad');
    const all = [{ id: 1 }, { id: 2, broadcast: true }, { id: 3, broadcast: false }];
    expect(splitBroadcast(all)).toEqual({
      listed: [{ id: 1 }, { id: 3, broadcast: false }],
      broadcast: [{ id: 2, broadcast: true }],
    });
    expect(broadcastSummary(1)).toMatch(/^1 voice from/);
    expect(broadcastSummary(31)).toMatch(/^31 voices from/);
  });
});
