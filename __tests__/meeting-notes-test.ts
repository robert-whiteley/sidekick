/**
 * Meeting notes when asked (src/engine/meeting-notes.ts): the parts that are code. The model
 * writes the note's lines (bench: decide and fill, the recap tool's `meeting`); code reads a
 * stored note back, lays the answer out, finds the voices without a name and names one.
 */
import {
  type Conversation,
  type ConversationNote,
  type HeardLine,
  meetingText,
  noteText,
  parseNoteText,
  pickVoice,
  actionFollowups,
  remindersCard,
  unnamedVoices,
} from '@/memory/conversation-note-logic';
import { TURN_TOOLS } from '@/engine/decide-logic';
import { DEVICE_TOOLS, offeredNow } from '@/engine/device-tools-logic';
import {
  forgetMeetingVoices,
  showVoices,
  VOICES_TTL_MS,
  voicesToName,
} from '@/engine/meeting-voices';
import { toolByName, validateCall } from '@/engine/tools-logic';

const AT = new Date(2026, 11, 5, 14, 10).getTime();
const line = (i: number, who: string, o: Partial<HeardLine> = {}): HeardLine => ({
  id: i,
  at: AT + i * 10_000,
  text: `line ${i}`,
  who,
  isOwner: who === 'Me',
  speakerId: who === 'Me' ? 1 : null,
  ...o,
});
const conv = (lines: HeardLine[]): Conversation => ({
  from: lines[0].at,
  to: lines[lines.length - 1].at,
  lines,
});

const NOTE: ConversationNote = {
  people: ['Sam', 'Person 2'],
  topics: ['the launch date', 'the budget'],
  decisions: ['launch on 12 January'],
  actions: ['Sam will send the deck by Friday', 'I will book the room'],
  done: ['Person 2 sent the invoice'],
  summary: 'We set the launch date and went over the budget.',
  details: ['budget is 4,000 euros'],
};

describe('a stored note read back', () => {
  it('gives the same note as was written', () => {
    expect(parseNoteText(noteText(NOTE))).toEqual(NOTE);
  });
  it('reads a note with only a summary, and one with none', () => {
    const bare = { ...NOTE, topics: [], decisions: [], actions: [], done: [], details: undefined };
    expect(parseNoteText(noteText(bare))).toEqual({ ...bare, details: undefined });
    const noSummary = { ...NOTE, summary: '' };
    expect(parseNoteText(noteText(noSummary))?.summary).toBe('');
    expect(parseNoteText(noteText(noSummary))?.topics).toEqual(NOTE.topics);
  });
  it('is null for text that is not a note', () => {
    expect(parseNoteText('Buy milk')).toBeNull();
  });
});

describe('the answer', () => {
  const text = meetingText(NOTE, { from: AT, to: AT + 32 * 60_000 });
  it('says who and when, then summary, decisions and action items as lists', () => {
    expect(text.split('\n')).toEqual([
      '**Conversation with Sam, Person 2 and me** (14:10–14:42)',
      'We set the launch date and went over the budget.',
      '**Topics**',
      '- the launch date',
      '- the budget',
      '**Decisions**',
      '- launch on 12 January',
      '**Action items**',
      '- Sam will send the deck by Friday',
      '- I will book the room',
      '**Done**',
      '- Person 2 sent the invoice',
      '**Details**',
      '- budget is 4,000 euros',
    ]);
  });
  it('leaves out a part with nothing in it', () => {
    const t = meetingText({ ...NOTE, decisions: [], done: [], details: [] }, { from: AT, to: AT });
    expect(t).not.toMatch(/Decisions|Done|Details/);
  });
  it('the reminders card says exactly what would be added', () => {
    const items = actionFollowups(NOTE.actions, AT, 0);
    expect(remindersCard(items)).toMatch(
      /^Add these 2 action items to your reminders\?\n• .*send the deck \(\w+day, \w+ \d+, \d{4}\)\n• I will book the room$/,
    );
    expect(remindersCard(items.slice(1))).toMatch(/^Add this action item to/);
  });
});

describe('voices without a name', () => {
  const c = conv([
    line(0, 'Me'),
    line(1, 'Sam', { speakerId: 2, named: true }),
    line(2, 'Person 2', { speakerId: 3 }),
    line(3, 'Person 2', { speakerId: 3 }),
    line(4, 'Someone'),
    line(5, 'TV or radio', { speakerId: 4, broadcast: true }),
    line(6, 'Person (asked for bread)', { speakerId: 5 }),
  ]);
  it('are the people heard whose voice has no name: not the owner, a named voice or a TV', () => {
    expect(unnamedVoices(c)).toEqual([
      { id: 3, label: 'Person 2' },
      { id: 5, label: 'Person (asked for bread)' },
    ]);
  });
  it('are picked by label, by number, or as the only one there is', () => {
    const vs = [
      { id: 3, label: 'Person 2' },
      { id: 6, label: 'Person 4' },
    ];
    expect(pickVoice('Person 2', vs)?.id).toBe(3);
    expect(pickVoice('person 4.', vs)?.id).toBe(6);
    expect(pickVoice('speaker 4', vs)?.id).toBe(6);
    expect(pickVoice('the other one', vs)).toBeNull();
    expect(pickVoice('the other one', [vs[0]])?.id).toBe(3);
  });
});

describe('the name_voice tool', () => {
  afterEach(forgetMeetingVoices);
  it('is offered only while notes just shown have an unnamed voice, with that request only', () => {
    expect(DEVICE_TOOLS.map((t) => t.name)).toContain('name_voice');
    expect(TURN_TOOLS.has('name_voice')).toBe(true);
    expect(offeredNow('name_voice', {})).toBe(false);
    expect(offeredNow('name_voice', { voices: true })).toBe(true);
  });
  it('the voices are kept for a few minutes, and a new chat forgets them', () => {
    showVoices([{ id: 3, label: 'Person 2' }], AT);
    expect(voicesToName(AT + VOICES_TTL_MS - 1)).toHaveLength(1);
    expect(voicesToName(AT + VOICES_TTL_MS + 1)).toEqual([]);
    showVoices([{ id: 3, label: 'Person 2' }], AT);
    forgetMeetingVoices();
    expect(voicesToName(AT)).toEqual([]);
  });
  it('takes a voice and a name; recap takes meeting', () => {
    expect(validateCall({ tool: 'name_voice', args: { voice: 'Person 2', name: 'Sam' } }).ok).toBe(
      true,
    );
    expect(validateCall({ tool: 'name_voice', args: { voice: 'Person 2' } }).ok).toBe(false);
    expect(validateCall({ tool: 'recap', args: { meeting: true } }).ok).toBe(true);
    expect(toolByName('recap')?.args.meeting?.type).toBe('boolean');
  });
});
