import {
  briefingDue,
  briefingText,
  dayBriefing,
  handsFreeActive,
  incomingSpeech,
  isCarDevice,
  newIncoming,
  readIncomingWanted,
} from '@/engine/hands-free-logic';
import type { MessageThread } from '@/integrations/native';

test('car kits by name; headphones are not cars', () => {
  const bt = (name: string) => ({ kind: 'bluetooth', name });
  expect(isCarDevice(bt('VW BT 4521'))).toBe(true);
  expect(isCarDevice(bt('My Car'))).toBe(true);
  expect(isCarDevice(bt('Uconnect'))).toBe(true);
  expect(isCarDevice(bt('Toyota Corolla'))).toBe(true);
  expect(isCarDevice(bt('Galaxy Buds2'))).toBe(false);
  expect(isCarDevice(bt('AirPods Pro'))).toBe(false);
  expect(isCarDevice(bt('Jabra Elite 75t'))).toBe(false);
  expect(isCarDevice(bt('Sony WH-1000XM5'))).toBe(false);
  expect(isCarDevice({ kind: 'wired', name: 'Car' })).toBe(false);
});

test('hands-free: auto follows car or walk mode; on/off force it', () => {
  expect(handsFreeActive(null, { car: false, walkMode: false })).toBe(false);
  expect(handsFreeActive(null, { car: true, walkMode: false })).toBe(true);
  expect(handsFreeActive('auto', { car: false, walkMode: true })).toBe(true);
  expect(handsFreeActive('on', { car: false, walkMode: false })).toBe(true);
  expect(handsFreeActive('off', { car: true, walkMode: true })).toBe(false);
});

const thread = (o: Partial<MessageThread>): MessageThread => ({
  key: 'k',
  pkg: 'com.whatsapp',
  app: 'WhatsApp',
  conversation: 'Sam',
  sender: 'Sam',
  text: 'Running late',
  at: 100,
  canReply: true,
  ...o,
});

test('read incoming: off by default; headphones or car; newest per chat', () => {
  expect(readIncomingWanted(null, { headphones: true, handsFree: true })).toBe(false);
  expect(readIncomingWanted('headphones', { headphones: false, handsFree: false })).toBe(false);
  expect(readIncomingWanted('headphones', { headphones: true, handsFree: false })).toBe(true);
  expect(readIncomingWanted('headphones', { headphones: false, handsFree: true })).toBe(true);
  expect(readIncomingWanted('always', { headphones: false, handsFree: false })).toBe(true);
  const list = [
    thread({ at: 50 }),
    thread({ at: 120, text: 'Still coming?' }),
    thread({ at: 110, text: 'Hi', conversation: 'Jo', sender: 'Jo' }),
  ];
  const fresh = newIncoming(list, 100);
  expect(fresh.map((t) => t.text)).toEqual(['Hi', 'Still coming?']);
  expect(incomingSpeech(fresh[1])).toBe(
    'Sam on WhatsApp says: Still coming? Say reply and your answer.',
  );
  expect(incomingSpeech(thread({ conversation: 'Family', sender: 'Jo', canReply: false }))).toBe(
    'Jo in Family on WhatsApp says: Running late',
  );
  expect(incomingSpeech(thread({ text: 'x'.repeat(400) })).length).toBeLessThan(340);
});

test('the phone’s own words for a text it hides are not read aloud', () => {
  expect(newIncoming([thread({ at: 150, sender: '', conversation: '', hidden: true })], 100)).toEqual([]); // prettier-ignore
});

test('briefing: due once a day after its time; calendar + digest', () => {
  const now = new Date(2026, 10, 25, 9, 0);
  expect(briefingDue(now, 8 * 60, null)).toBe(true);
  expect(briefingDue(now, 10 * 60, null)).toBe(false);
  expect(briefingDue(now, 8 * 60, new Date(2026, 10, 25, 8, 30).getTime())).toBe(false);
  expect(briefingDue(now, 8 * 60, new Date(2026, 10, 24, 8, 30).getTime())).toBe(true);
  const events = [
    { title: 'Standup', start: new Date(2026, 10, 25, 10).getTime(), allDay: false },
    { title: 'Holiday', start: new Date(2026, 10, 25).getTime(), allDay: true },
    { title: 'Tomorrow', start: new Date(2026, 10, 26, 10).getTime(), allDay: false },
  ];
  const t = briefingText(events, 'Today: Call mum.', now)!;
  expect(t).toMatch(/^On your calendar: Holiday; Standup at .*10.*\. Today: Call mum\.$/);
  expect(t).not.toContain('Tomorrow');
  expect(briefingText([], null, now)).toBeNull();
});

test('day briefing: tomorrow from the afternoon on, birthdays, suggestions waiting', () => {
  const at = (d: number, h: number) => new Date(2026, 10, d, h).getTime();
  const events = [
    { title: 'Standup', start: at(25, 9), allDay: false },
    { title: 'Dinner', start: at(25, 19), allDay: false },
    { title: 'Dentist', start: at(26, 10), allDay: false },
  ];
  const morning = dayBriefing(
    { events, digest: null, dueTomorrow: ['Send the form'], birthdays: ['Sam today'], waiting: 2 },
    new Date(2026, 10, 25, 8),
  )!;
  expect(morning).toContain('Standup');
  expect(morning).not.toContain('Dentist');
  expect(morning).not.toContain('Send the form');
  expect(morning).toContain('Birthdays: Sam today.');
  expect(morning).toContain('2 suggested follow-ups wait for your OK in Memory.');
  const evening = dayBriefing(
    { events, digest: null, dueTomorrow: ['Send the form'], waiting: 1 },
    new Date(2026, 10, 25, 18),
  )!;
  expect(evening).not.toContain('Standup');
  expect(evening).toContain('Dinner');
  expect(evening).toMatch(/Tomorrow: Dentist at .*; Send the form\./);
  expect(evening).toContain('1 suggested follow-up waits');
  expect(dayBriefing({ events: [], digest: null }, new Date(2026, 10, 25, 18))).toBeNull();
});
