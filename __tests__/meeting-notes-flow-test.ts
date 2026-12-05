/**
 * Meeting notes when asked, end to end with the model and the storage stubbed
 * (src/engine/meeting-notes.ts, conversation-notes.ts noteNow): answered from the note kept
 * when it is up to date, written now otherwise, nothing saved with notes off, action items
 * offered as reminders on a card, and an unnamed voice named afterwards.
 */
import { Platform } from 'react-native';

import { answerCard, resetContinue, waitingCard } from '@/engine/continue-request';
import { answerMeetingNotes, nameVoice } from '@/engine/meeting-notes';
import { forgetMeetingVoices, voicesToName } from '@/engine/meeting-voices';
import type { HeardLine, LiveNote } from '@/memory/conversation-note-logic';

const mockAsk = jest.fn();
const mockStore = {
  lines: [] as HeardLine[],
  live: null as LiveNote | null,
  notes: [] as { id: number; from: number; to: number; text: string }[],
  until: 0,
  synced: [] as unknown[],
};
const mockSettings = { conversationNotes: 'auto', offTheRecord: false, consent: 'auto' };
const mockFollowups = {
  list: [] as { id: number; title: string; dueAt: number | null; status: string }[],
  added: [] as { title: string; kind: string }[],
  approved: [] as number[],
};
const mockNamed: [number, string][] = [];

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { listenActive: () => true, llmIsLoaded: () => true },
}));
jest.mock('@/engine/llm', () => ({
  askLlm: (prompt: string) => mockAsk(prompt),
  askLlmInBackground: jest.fn(),
  cancelLlm: jest.fn(),
}));
jest.mock('@/engine/settings', () => ({ getSettings: () => mockSettings }));
jest.mock('@/engine/background-budget', () => ({
  backgroundPassAllowed: () => true,
  heldBack: () => false,
}));
jest.mock('@/memory/conversation-notes', () => ({
  heardLinesSince: async (after: number) => mockStore.lines.filter((l) => l.at > after),
  loadLive: async () => mockStore.live,
  saveLive: async (l: LiveNote | null) => {
    mockStore.live = l;
  },
  notesUntil: async () => mockStore.until,
  setNotesUntil: jest.fn(),
  noteStartedAt: async (from: number) => mockStore.notes.find((n) => n.from === from) ?? null,
  saveNote: async (from: number, to: number, text: string) => {
    mockStore.notes.push({ id: mockStore.notes.length + 1, from, to, text });
    return mockStore.notes.length;
  },
  updateNote: async (id: number, from: number, to: number, text: string) => {
    const n = mockStore.notes.find((x) => x.id === id);
    if (n) Object.assign(n, { from, to, text });
    return !!n;
  },
  removeNote: jest.fn(),
  markHeardAs: async (broadcast: number[]) => broadcast,
  syncNoteFollowups: async (...a: unknown[]) => {
    mockStore.synced.push(a);
  },
}));
jest.mock('@/memory/followups', () => ({
  listFollowups: async () => mockFollowups.list,
  addFollowup: async (f: { title: string; kind: string }) => {
    mockFollowups.added.push(f);
  },
  updateFollowup: async (id: number) => {
    mockFollowups.approved.push(id);
  },
}));
jest.mock('@/memory/store', () => ({
  nameSpeaker: async (id: number, name: string) => {
    mockNamed.push([id, name]);
  },
}));
jest.mock('@/engine/reminders-tool', () => ({
  remindersInApple: () => false,
  addToAppleReminders: jest.fn(),
}));

const NOW = new Date(2026, 11, 5, 15, 0).getTime();
const START = NOW - 20 * 60_000;
const said = (i: number, who: string, text: string, o: Partial<HeardLine> = {}): HeardLine => ({
  id: i,
  at: START + i * 30_000,
  text,
  who,
  isOwner: who === 'Me',
  speakerId: who === 'Me' ? 1 : null,
  ...o,
});
const MEETING = [
  said(0, 'Me', 'Shall we go for the twelfth of January?'),
  said(1, 'Person 2', 'Yes, the twelfth works. I will send the deck by Friday.', { speakerId: 7 }),
  said(2, 'Me', 'Good. I will book the room.'),
];
const REPLY = [
  'Kind: conversation',
  'Topics: the launch date',
  'Decisions: launch on 12 January',
  'Actions: Person 2 will send the deck by Friday; I will book the room',
  'Summary: We agreed the launch date.',
].join('\n');

beforeEach(() => {
  Object.assign(mockStore, { lines: [...MEETING], live: null, notes: [], until: 0, synced: [] });
  Object.assign(mockSettings, { conversationNotes: 'auto', offTheRecord: false });
  Object.assign(mockFollowups, { list: [], added: [], approved: [] });
  mockNamed.length = 0;
  mockAsk.mockReset().mockResolvedValue({ text: REPLY });
  resetContinue();
  forgetMeetingVoices();
  Platform.OS = 'android';
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

it('writes the note now when none is kept, saves it, and answers in parts', async () => {
  const r = await answerMeetingNotes(null, () => {}, NOW);
  expect(mockAsk).toHaveBeenCalledTimes(1);
  expect(r.text).toContain('**Conversation with Person 2 and me**');
  expect(r.text).toContain('**Decisions**\n- launch on 12 January');
  expect(r.text).toContain('**Action items**\n- Person 2 will send the deck by Friday');
  expect(mockStore.notes).toHaveLength(1);
  expect(mockStore.synced).toHaveLength(1);
  // The live notes carry on from here rather than writing a second note.
  expect(mockStore.live).toMatchObject({ from: MEETING[0].at, noteId: 1, handled: 3 });
});

it('answers from the note kept when it covers everything heard: no model pass', async () => {
  await answerMeetingNotes(null, () => {}, NOW);
  mockAsk.mockClear();
  const r = await answerMeetingNotes(null, () => {}, NOW);
  expect(mockAsk).not.toHaveBeenCalled();
  expect(r.local).toBe(true);
  expect(r.text).toContain('launch on 12 January');
  // A finished conversation's note, read back from storage.
  mockStore.live = null;
  const again = await answerMeetingNotes(null, () => {}, NOW);
  expect(mockAsk).not.toHaveBeenCalled();
  expect(again.text).toContain('- I will book the room');
});

it('brings the note up to date when more was said since', async () => {
  await answerMeetingNotes(null, () => {}, NOW);
  mockStore.lines.push(said(3, 'Person 2', 'And I will invite Dana.', { speakerId: 7 }));
  mockAsk.mockClear().mockResolvedValue({
    text: `${REPLY.replace('I will book the room', 'I will book the room; Person 2 will invite Dana')}`,
  });
  const r = await answerMeetingNotes(null, () => {}, NOW);
  expect(mockAsk).toHaveBeenCalledTimes(1);
  expect(mockAsk.mock.calls[0][0]).toContain('Said since:');
  expect(r.text).toContain('- Person 2 will invite Dana');
  expect(mockStore.notes).toHaveLength(1);
});

it('with notes switched off or off the record it answers and saves nothing', async () => {
  mockSettings.conversationNotes = 'off';
  const r = await answerMeetingNotes(null, () => {}, NOW);
  expect(r.text).toContain('launch on 12 January');
  expect(mockStore.notes).toEqual([]);
  expect(mockStore.live).toBeNull();
  mockSettings.conversationNotes = 'auto';
  mockSettings.offTheRecord = true;
  await answerMeetingNotes(null, () => {}, NOW);
  expect(mockStore.notes).toEqual([]);
});

it('says so when no conversation with someone else was heard, or it was a broadcast', async () => {
  mockStore.lines = [said(0, 'Me', 'Talking to myself')];
  Platform.OS = 'ios';
  expect((await answerMeetingNotes(null, () => {}, NOW)).text).toMatch(/not available on iPhone/);
  Platform.OS = 'android';
  const none = await answerMeetingNotes(null, () => {}, NOW);
  expect(none.text).toMatch(/haven't heard a conversation with anyone else/);
  expect(mockAsk).not.toHaveBeenCalled();
  // Voices that never took turns with the owner, and the model calls it a broadcast.
  mockStore.lines = [0, 1, 2].map((i) =>
    said(i, 'Person 2', `And it is a goal ${i}`, { speakerId: 7 }),
  );
  mockAsk.mockResolvedValue({ text: 'Kind: broadcast\nTopics: football\nSummary: A match.' });
  const tv = await answerMeetingNotes(null, () => {}, NOW);
  expect(tv.text).toMatch(/nothing in it I could make notes of/);
  expect(waitingCard(NOW)).toBeNull();
});

it('offers the action items as reminders on a card; nothing is added before the yes', async () => {
  mockFollowups.list = [
    { id: 4, title: 'Person 2 will send the deck', dueAt: null, status: 'suggested' },
  ];
  await answerMeetingNotes(null, () => {}, NOW);
  const card = waitingCard(NOW);
  expect(card?.text).toMatch(/^Add these 2 action items to your reminders\?/);
  expect(mockFollowups.added).toEqual([]);
  expect(mockFollowups.approved).toEqual([]);
  expect(await answerCard(true, NOW)).toBe('Added 2 reminders from the meeting.');
  // The one the live notes had suggested is approved, the other added: none twice.
  expect(mockFollowups.approved).toEqual([4]);
  expect(mockFollowups.added.map((f) => f.title)).toEqual(['I will book the room']);
});

it('a no to the card adds nothing', async () => {
  await answerMeetingNotes(null, () => {}, NOW);
  await answerCard(false, NOW);
  expect(mockFollowups.added).toEqual([]);
});

it('names an unnamed voice afterwards, and only one from the notes shown', async () => {
  expect(await nameVoice('Person 2', 'Sam', NOW)).toMatch(/no unnamed voice/);
  const r = await answerMeetingNotes(null, () => {}, NOW);
  expect(r.text).toMatch(/Tell me who Person 2 is/);
  expect(voicesToName(NOW)).toEqual([{ id: 7, label: 'Person 2' }]);
  expect(await nameVoice('Person 2', 'Sam', NOW)).toMatch(/^Person 2 is Sam from now on/);
  expect(mockNamed).toEqual([[7, 'Sam']]);
  expect(voicesToName(NOW)).toEqual([]);
});
