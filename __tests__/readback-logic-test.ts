import {
  confirmFromModel,
  editedFields,
  readBackText,
  readBackWanted,
  retimed,
} from '@/engine/readback-logic';
import type { Draft } from '@/integrations/types';

const msg = {
  id: 'm',
  kind: 'message',
  title: 'Message to Sam',
  fields: { name: 'Sam', to: '+440000', text: "I'm running late", app: 'sms' },
  integration: 'messages',
  status: 'draft',
  at: 0,
} as Draft;
const email = {
  id: 'e',
  kind: 'email',
  title: 'Email to Jo',
  fields: { name: 'Jo', to: 'jo@example.com', subject: 'Report', body: 'It is attached.' },
  integration: 'gmail',
  status: 'draft',
  at: 0,
} as Draft;
const event = {
  id: 'v',
  kind: 'event',
  title: 'Dentist',
  fields: {
    title: 'Dentist',
    start: new Date(2026, 11, 4, 15, 0).getTime(),
    end: new Date(2026, 11, 4, 16, 0).getTime(),
    allDay: false,
    location: '',
  },
  integration: 'calendar',
  status: 'draft',
  at: 0,
} as Draft;

test('read-back says who, what and asks', () => {
  expect(readBackText(msg)).toBe("Text to Sam: I'm running late. Send it?");
  expect(readBackText(email)).toBe('Email to Jo, subject Report: It is attached. Send it?');
  expect(readBackText(event)).toMatch(
    /^Add Dentist, Friday, .*(4.*December|December.*4).*, to your calendar\?$/,
  );
  expect(readBackText({ ...msg, fields: { ...msg.fields, replyKey: 'k' } } as Draft)).toMatch(
    /^Reply to Sam:/,
  );
  expect(
    readBackText({ ...msg, scheduledAt: new Date(2026, 11, 4, 18).getTime() } as Draft),
  ).toMatch(/^Text to Sam at .*: I'm running late\. Send it\?$/);
});

test('read-back wanted: voice (Recommended) only when spoken or hands-free', () => {
  const o = { spoken: false, handsFree: false };
  expect(readBackWanted(null, o)).toBe(false);
  expect(readBackWanted(null, { ...o, spoken: true })).toBe(true);
  expect(readBackWanted(null, { ...o, handsFree: true })).toBe(true);
  expect(readBackWanted('always', o)).toBe(true);
  expect(readBackWanted('off', { ...o, spoken: true })).toBe(false);
});

test('edits change the right field', () => {
  expect(editedFields(msg, { kind: 'replace', text: 'On my way' })).toEqual({ text: 'On my way' });
  expect(editedFields(msg, { kind: 'append', text: 'sorry' })).toEqual({
    text: "I'm running late. Sorry",
  });
  expect(editedFields(email, { kind: 'append', text: 'thanks' })).toEqual({
    body: 'It is attached. Thanks',
  });
  expect(editedFields(event, { kind: 'replace', text: 'Dentist check-up' })).toEqual({
    title: 'Dentist check-up',
  });
  expect(editedFields(msg, { kind: 'yes' })).toBeNull();
});

test('the model reply is read safely', () => {
  expect(confirmFromModel('{"answer":"replace","text":"Hi!"}')).toEqual({
    kind: 'replace',
    text: 'Hi!',
  });
  expect(confirmFromModel('Sure: {"answer":"yes"}')).toEqual({ kind: 'yes' });
  expect(confirmFromModel('{"answer":"other"}')).toBeNull();
  expect(confirmFromModel('{"answer":"append"}')).toBeNull();
  expect(confirmFromModel('nope')).toBeNull();
});

describe('retimed and a change read from the model', () => {
  const now = new Date(2026, 11, 21, 10, 0);
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
  const ev = {
    id: 'e',
    kind: 'event',
    title: 'Add Test',
    fields: { title: 'Test', start: at(25, 14), end: at(25, 15), allDay: false, location: '' },
    integration: 'calendar',
    status: 'draft',
    at: 0,
  } as Draft;
  const text = {
    id: 'm',
    kind: 'message',
    title: 'Text',
    fields: { name: 'Sam', to: '+1', text: 'Hi', app: 'sms' },
    integration: 'messages',
    status: 'draft',
    at: 0,
  } as Draft;

  it('a time alone keeps the day; a day alone keeps the time', () => {
    expect(retimed(ev, '', '4pm', now)).toEqual({
      start: at(25, 16),
      end: at(25, 17),
      allDay: false,
    });
    expect(retimed(ev, 'tomorrow', '', now)).toEqual({
      start: at(22, 14),
      end: at(22, 15),
      allDay: false,
    });
    expect(retimed(ev, 'tomorrow', '9:30', now)).toMatchObject({ start: at(22, 9, 30) });
  });

  it('a message is sent at the time said; a past or unread time is null', () => {
    expect(retimed(text, '', '6pm', now)).toEqual({ scheduledAt: at(21, 18) });
    expect(retimed(text, 'tomorrow', '', now)).toMatchObject({ scheduledAt: expect.any(Number) });
    expect(retimed(text, '', 'whenever', now)).toBeNull();
    expect(retimed(text, '', '', now)).toBeNull();
  });

  it('reads a change with only the parts said', () => {
    expect(confirmFromModel('{"answer":"change","subject":"Invoice","time":""}')).toEqual({
      kind: 'change',
      change: { subject: 'Invoice' },
    });
    expect(confirmFromModel('{"answer":"change"}')).toBeNull();
  });
});
