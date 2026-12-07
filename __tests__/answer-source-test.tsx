/**
 * Where an answer from memory came from (answer-source.ts): the model names the note it used,
 * and the chat shows it under the answer in the Sources chip (SourcesChip.tsx).
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  givenNotes,
  parseUsedNote,
  sourceOf,
  usedNote,
  usedNotePrompt,
  USED_NOTE_SYSTEM,
} from '@/engine/answer-source';
import { LIGHT } from '@/features/ask/theme';
import { LookupOffer } from '@/features/ask/SourceLine';
import { SourcesChip } from '@/features/ask/SourcesChip';
import type { Moment } from '@/memory/store';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (h: string) => mockPush(h) } }));

const moment = (id: number, kind: string, text: string): Moment => ({
  id,
  kind,
  at: new Date('2026-12-03T10:12:00').getTime(),
  text,
  speakerId: null,
  speakerName: null,
  isOwner: true,
  photoPath: null,
  place: null,
});

const notes = givenNotes(
  ['My locker code is 2468'],
  [moment(1, 'note', 'Car insurance renews on 14 March.'), moment(2, 'speech', 'Bins on Tuesday.')],
);

test('the notes are numbered as given: facts first, then the moments', () => {
  const p = usedNotePrompt('When does my insurance renew?', 'On 14 March.', notes);
  expect(p).toContain('1. My locker code is 2468\n2. Car insurance renews on 14 March.\n3. Bins');
  expect(p).toMatch(/Note number:$/);
  expect(USED_NOTE_SYSTEM).toContain('or 0 if it is drawn from none');
});

test('the model’s number is that note; 0, nothing or a number out of range is none', () => {
  expect(parseUsedNote('2', notes)).toBe(notes[1]);
  expect(parseUsedNote('Note 1.', notes)).toBe(notes[0]);
  expect(parseUsedNote('0', notes)).toBeUndefined();
  expect(parseUsedNote('7', notes)).toBeUndefined();
  expect(parseUsedNote('', notes)).toBeUndefined();
});

test('nothing is asked with no notes or no answer', async () => {
  const ask = jest.fn(async () => '1');
  expect(await usedNote('q', 'a', [], ask)).toBeUndefined();
  expect(await usedNote('q', ' ', notes, ask)).toBeUndefined();
  expect(ask).not.toHaveBeenCalled();
  expect(await usedNote('q', 'a', notes, ask)).toBe(notes[0]);
  // A check that fails shows no source.
  expect(
    await usedNote('q', 'a', notes, async () => {
      throw new Error('busy');
    }),
  ).toBeUndefined();
});

test('a source says what kind of note and when; a saved fact says so', () => {
  expect(sourceOf(notes[0])).toEqual({
    label: 'Saved fact',
    text: 'My locker code is 2468',
    fact: true,
  });
  const s = sourceOf(notes[1]);
  expect(s.label).toMatch(/^Note, .*\b3\b/);
  expect(s.text).toBe('Car insurance renews on 14 March.');
  expect(sourceOf({ fact: 'x'.repeat(900) }).text.length).toBeLessThanOrEqual(601);
});

test('the Sources chip opens the note’s words; a saved fact links to the Memory page', async () => {
  await render(<SourcesChip memory={sourceOf(notes[0])} theme={LIGHT} />);
  expect(screen.getByText('Sources · 1')).toBeTruthy();
  expect(screen.queryByText('My locker code is 2468')).toBeNull();
  await fireEvent.press(screen.getByText('Sources · 1'));
  expect(screen.getByText('From your memory · Saved fact')).toBeTruthy();
  expect(screen.getByText('My locker code is 2468')).toBeTruthy();
  await fireEvent.press(screen.getByText('Open saved facts'));
  expect(mockPush).toHaveBeenCalledWith('/memory?tab=you');
});

test('“Look it up online” is one tap', async () => {
  const onPress = jest.fn();
  await render(<LookupOffer onPress={onPress} />);
  await fireEvent.press(screen.getByText('Look it up online'));
  expect(onPress).toHaveBeenCalledTimes(1);
});
