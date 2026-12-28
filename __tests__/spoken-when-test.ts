/** A reminder's time in words: set when two readings agree, asked for otherwise (spoken-when.ts). */
import { askedField, finishAsked } from '@/engine/asked-back';
import { ASK_REMIND_TIME, askBeforeCall } from '@/engine/clarify-logic';
import { CLOCK_CHECK_SYSTEM, CLOCK_PARTS_SYSTEM } from '@/engine/clock-half-logic';
import { parseSpokenTime, settledWhen, SPOKEN_TIME_SYSTEM } from '@/engine/spoken-when';
import { gateFor, requestFor, riskOf } from '@/engine/approval-logic';
import { reminderRequest } from '@/integrations/reminders-logic';
import { parseReminderRequest, parseWhen } from '@/memory/followup-logic';

// Tuesday 22 December 2026, 19:25.
const NOW = new Date(2026, 11, 22, 19, 25);
const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).getTime();

const settle = (q: string, args: object, english: string, parts = '', kind = '') =>
  settledWhen('reminder', q, args as Record<string, unknown>, NOW, async (_p, system) =>
    system === SPOKEN_TIME_SYSTEM ? english : system === CLOCK_PARTS_SYSTEM ? parts : system === CLOCK_CHECK_SYSTEM ? kind : '?'); // prettier-ignore
const due = (a: Record<string, unknown>) =>
  parseReminderRequest(reminderRequest(String(a.what), String(a.when), String(a.repeat ?? '')), NOW); // prettier-ignore

test('the time said in English', () => {
  const face = (x: string) => parseSpokenTime(x)?.at;
  expect(face('half before nine')).toBe(8 * 60 + 30);
  expect(face('half past nine in the evening')).toBe(9 * 60 + 30);
  expect(face('quarter to twelve')).toBe(11 * 60 + 45);
  expect(face('ten past half before six')).toBe(5 * 60 + 40);
  expect(face('twenty five to one')).toBe(35);
  expect(face('eight twenty in the morning')).toBe(8 * 60 + 20);
  expect(face('noon')).toBe(0);
  expect(parseSpokenTime('none')).toBeNull();
  expect(parseSpokenTime('nine ten to')).toBeUndefined();
});

test('a time the argument step got wrong is put right by two other readings', async () => {
  const q = 'Rappelle-moi demain à une heure et demie de l’après-midi de rendre les clés';
  const args = { what: 'rendre les clés', when: 'tomorrow at 2:30 PM' };
  const r = await settle(q, args, 'half past one in the afternoon', 'fr; 1; half', 'French; half');
  expect(due(r)?.dueAt).toBe(at(23, 13, 30));
});

test('a day kept with its hour lost gets the hour, or is asked for it', async () => {
  const q = 'Recuérdame mañana a las seis y veinte de la tarde sacar el pan';
  const args = { what: 'sacar el pan', when: '23 December 2026' };
  const ok = await settle(q, args, 'twenty past six in the afternoon', 'es; 6; 20 after', 'Spanish; minutes'); // prettier-ignore
  expect(due(ok)?.dueAt).toBe(at(23, 18, 20));
  const odd = await settle(q, args, 'twenty past six in the afternoon', 'es; 7; 20 before', 'Spanish; minutes'); // prettier-ignore
  expect(odd.unsure).toBe('time');
  expect(askBeforeCall('reminder', odd, q, { chatEmpty: true, now: NOW })).toEqual({ ask: ASK_REMIND_TIME }); // prettier-ignore
});

test('a half counted towards the hour named', async () => {
  const q = 'Erinnere mich heute Abend um halb zehn an den Ofen';
  const args = { what: 'den Ofen', when: 'tonight at 9:30 PM' };
  const r = await settle(q, args, 'half past ten in the evening', 'de; 10; half', 'German; half');
  expect(due(r)?.dueAt).toBe(at(22, 21, 30));
});

test('a half beside another hour in each reading is asked for', async () => {
  const q = 'Erinnere mich morgen um halb drei an den Zahnarzt';
  const args = { what: 'Zahnarzt', when: 'tomorrow' };
  const r = await settle(q, args, 'half before three', 'de; 4; half', 'German; half');
  expect(r.unsure).toBe('time');
});

test('the English request’s own reading does not win over the settled one', async () => {
  const q = 'Remind me at half ten tonight to lock the shed';
  const r = await settle(q, { what: 'lock the shed', when: 'half ten tonight' }, 'half past ten at night', 'en; 10; half', 'English; half'); // prettier-ignore
  expect(r.when).toBe('Tuesday 22 December 2026 at 10:30pm');
  expect(due(r)?.dueAt).toBe(at(22, 22, 30));
});

test('no half of the day said and none written: asked', async () => {
  const q = 'Ricordami giovedì alle quattro e dieci del pacco';
  const r = await settle(q, { what: 'pacco', when: 'Thursday' }, 'ten past four', 'it; 4; 10 after', 'Italian; minutes'); // prettier-ignore
  expect(r.unsure).toBe('time');
});

test('the day the request names stands, and one nobody read is asked for', async () => {
  const day = await settle('Erinnere mich übermorgen an die Schuhe', { what: 'Schuhe', when: 'tomorrow' }, 'none'); // prettier-ignore
  expect(day.when).toBe('Thursday 24 December 2026');
  const q = 'Påminn mig på onsdag klockan tjugo över nio på morgonen om skorna';
  const lost = await settle(q, { what: 'skorna', when: 'onsdag' }, 'twenty past nine in the morning', 'sv; 9; 20 after', 'Swedish; minutes'); // prettier-ignore
  expect(lost.unsure).toBe('when');
  // The day only the when has, within two days of now.
  const soon = await settle('Herinner me donderdagavond om tien over zeven aan de les', { what: 'de les', when: 'Thursday evening at 7:10' }, 'ten past seven in the evening', 'nl; 7; 10 after', 'Dutch; minutes'); // prettier-ignore
  expect(soon.when).toBe('Thursday 24 December 2026 at 7:10pm');
});

test('words of the start that nobody read are asked about', async () => {
  const look = (q: string, when: string, wrote: string) =>
    settledWhen('reminder', q, { what: 'x', when }, NOW, async () => 'none', wrote);
  const hour = await look('Pojutrze o szóstej dwadzieścia rano przypomnij mi o psie', '24 December 2026', 'o szóstej dwadzieścia rano'); // prettier-ignore
  expect(hour).toMatchObject({ unsure: 'time', when: 'Thursday 24 December 2026' });
  expect((await look('Me lembra na terça de ligar', 'terça', 'terça')).unsure).toBe('when');
  expect((await look('Rappelle-moi vendredi d’appeler', 'vendredi', 'vendredi')).when).toBe('Friday 25 December 2026'); // prettier-ignore
});

test('a request with no clock time, or one in digits, is as it was', async () => {
  const args = { what: 'bread', when: 'tomorrow' };
  expect(await settle('Rappelle-moi demain d’acheter du pain', args, 'none')).toEqual({ ...args, when: 'Wednesday 23 December 2026' }); // prettier-ignore
  const never = async () => {
    throw new Error('asked');
  };
  expect(await settledWhen('reminder', 'Remind me tomorrow to buy bread', args, NOW, never)).toBe(args); // prettier-ignore
  expect(await settledWhen('reminder', 'Erinnere mich um 8:30 an Brot', args, NOW, never)).toBe(args); // prettier-ignore
});

test('a repeat is left to repeat-parts-logic.ts, and an hour nobody read is asked for', async () => {
  const args = { what: 'de hond wassen', when: 'Saturday at 2:45pm', repeat: 'weekly' };
  expect(await settledWhen('reminder', 'Elke zaterdag om kwart voor drie de hond wassen', args, NOW, async () => '')).toBe(args); // prettier-ignore
  const lost = await settle('明日の夕方七時半に犬を散歩させて', { what: '犬を散歩させる', when: '23 December 2026' }, 'none'); // prettier-ignore
  expect(lost.unsure).toBe('time');
});

test('the reply to the question goes with the day kept', async () => {
  expect(askedField('reminder', ASK_REMIND_TIME)).toBe('clock');
  const w = { tool: 'reminder', args: { what: 'x', when: 'Thursday 24 December 2026' }, question: 'q', ask: ASK_REMIND_TIME, field: 'clock' }; // prettier-ignore
  const o = { isReply: async () => true, fill: async () => ({ what: 'x', when: 'at 4:10 pm' }) };
  const done = await finishAsked(w, '16:10', o);
  expect(due(done!.args)?.dueAt).toBe(at(24, 16, 10));
});

test('a day said with more than its own word is not cut short', async () => {
  const two = await settle('Remind me the day after tomorrow at ten past five in the afternoon to rake the leaves', { what: 'rake the leaves', when: 'the day after tomorrow at ten past five in the afternoon' }, 'ten past five in the afternoon', 'en; 5; 10 after'); // prettier-ignore
  expect(two.when).toBe('Thursday 24 December 2026 at 5:10pm');
  const week = await settle('Erinnere mich nächste Woche am Donnerstag ans Rad', { what: 'Rad', when: 'next week' }, 'none'); // prettier-ignore
  expect(week.unsure).toBe('when');
  const next = await settle('Herinner me volgende week zaterdag aan de taart', { what: 'taart', when: 'next Saturday' }, 'none'); // prettier-ignore
  expect(next.unsure).toBe('when');
  // Two readings of the half of the day that differ.
  const half = await settle('Påminn mig imorgon bitti klockan åtta om nyckeln', { what: 'nyckeln', when: 'tomorrow at 8' }, 'eight in the evening', 'sv; 8; 0', 'Swedish; whole hour'); // prettier-ignore
  expect(half.unsure).toBe('time');
});

test('a weekday with its week', async () => {
  expect(new Date(parseWhen('Wednesday week', NOW)!.at).toDateString()).toBe(new Date(at(30, 0, 0)).toDateString()); // prettier-ignore
  expect(new Date(parseWhen('a week on Friday at 9am', NOW)!.at).toDateString()).toBe(new Date(new Date(2027, 0, 1, 9).getTime()).toDateString()); // prettier-ignore
  expect(new Date(parseWhen('Friday next week', NOW)!.at).toDateString()).toBe(new Date(new Date(2027, 0, 1).getTime()).toDateString()); // prettier-ignore
  expect(new Date(parseWhen('next week on Tuesday', NOW)!.at).toDateString()).toBe(new Date(at(29, 0, 0)).toDateString()); // prettier-ignore
  expect(new Date(parseWhen('next week', NOW)!.at).toDateString()).toBe(new Date(at(28, 0, 0)).toDateString()); // prettier-ignore
  // In another language which week it is, is not read: asked, never this week's.
  const q = 'Erinnere mich nächste Woche Freitag ans Auto';
  expect((await settledWhen('reminder', q, { what: 'Auto', when: 'nächste Woche Freitag' }, NOW, async () => 'none')).unsure).toBe('when'); // prettier-ignore
});

test('the card says the day and time in full', () => {
  const card = (tool: string, args: Record<string, unknown>) => requestFor(tool, args, {}, undefined, NOW).content; // prettier-ignore
  expect(card('reminder', { what: 'x', when: 'tomorrow at 9' })).toMatch(/Wednesday, December 23, 2026, 9:00/); // prettier-ignore
  expect(card('reminder', { what: 'x', when: 'Friday 25 December 2026 at 4:50pm' })).toMatch(/when: Friday, December 25, 2026, 4:50/); // prettier-ignore
  expect(card('reminder', { what: 'x', when: 'at 9:00am', repeat: 'daily' })).toMatch(/every day; first Wednesday, December 23, 2026, 9:00/); // prettier-ignore
  expect(card('alarm', { do: 'set', hour: 6, minute: 30 })).toMatch(/Wednesday, December 23, 2026, 6:30/); // prettier-ignore
  expect(card('alarm', { do: 'set', hour: 6, minute: 30, days: 'weekends' })).toMatch(/days: S\w+day, S\w+day/); // prettier-ignore
});

test('a time to be set is on a card of its own, also in a request already allowed', () => {
  const o = { askBeforeApps: true, grantedForRequest: true, routine: false };
  expect(gateFor(riskOf('reminder', { what: 'x' }), o)).toBe('ask');
  expect(gateFor(riskOf('alarm', { do: 'set' }), o)).toBe('ask');
  expect(gateFor(riskOf('note', { do: 'add' }), o)).toBe('run');
});

test('minutes beside an English hour', () => {
  expect(parseWhen('tomorrow at ten past six', NOW)?.at).toBe(at(23, 18, 10));
  expect(parseWhen('tomorrow at twenty to eight in the morning', NOW)?.at).toBe(at(23, 7, 40));
});
