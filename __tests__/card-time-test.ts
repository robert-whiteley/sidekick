/**
 * The time on a card is the time set: for a reminder, a repeat, an alarm, an event and a scheduled
 * message the card is read, OK is tapped, and what was kept is compared with what the card said.
 */
import { draftTime } from '@/engine/approval-logic';
import { drafts, planIntent, runAction, scheduleDraft } from '@/engine/actions';
import { APPROVE_ARM_MS, notices } from '@/engine/notices';
import { remindersToSet } from '@/engine/reminder-set';
import { runTool } from '@/engine/tools';
import { setIntegrationsNative } from '@/integrations/native';
import { setPrefsStore } from '@/integrations/prefs';
import { fullTime } from '@/memory/followup-logic';

const mockQueued: string[] = [];
const mockSaved: { start: number; end: number }[] = [];
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Share: { share: jest.fn() },
  Linking: { openURL: async () => {} },
  PermissionsAndroid: { check: async () => true },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/interpreter', () => ({ openInterpreter: jest.fn() }));
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ askBeforeApps: true, actionSend: 'ask', offTheRecord: false }),
}));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/integrations/lens', () => ({ sendToLens: jest.fn() }));
jest.mock('expo-notifications', () => ({}));
jest.mock('@/integrations/extras', () => ({ runExtra: jest.fn() }));
jest.mock('@/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('@/integrations/calendar', () => ({
  saveEvent: async (f: { start: number }) => {
    mockSaved.push(f as never);
    return { form: false, id: '1' };
  },
}));
jest.mock('@/integrations/contacts', () => ({
  contactNameList: async () => ['Sam Taylor'],
  findContact: async () => ({ name: 'Sam Taylor', phones: ['+441234'], emails: [] }),
}));
jest.mock('@/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@/memory/outbox', () => ({
  enqueue: async (_id: string, draft: string) => void mockQueued.push(draft),
  pending: async () => [],
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/activity', () => ({ searchActivity: jest.fn(), addActivity: jest.fn() }));
jest.mock('@/engine/reminders-tool', () => ({ addToAppleReminders: async () => null }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

const NOW = new Date(2026, 11, 22, 10, 0);
const setAlarm = jest.fn((..._a: unknown[]) => true);

beforeEach(() => {
  setPrefsStore({ get: () => null, set: () => {} });
  setIntegrationsNative({ setAlarm } as never);
});

/** Runs a tool to its card, taps OK, and gives the card's text and the outcome. */
async function tapped(tool: string, args: Record<string, unknown>, question: string) {
  const run = runTool(tool, args, question, { log: () => {}, now: NOW }, NOW);
  let card;
  for (let i = 0; i < 50 && !card; i++) {
    await new Promise((r) => setTimeout(r, 0));
    card = notices.all.find((n) => n.actions?.some((a) => a.id === 'allow'));
  }
  if (!card) throw new Error(`no card: ${JSON.stringify(await run)}`);
  notices.act(card.key, 'allow', Date.now() + APPROVE_ARM_MS + 1);
  return { card: card.text, out: await run };
}

// What the argument step wrote and what the request says differ in each: one of them is kept, and
// that is the one on the card.
const REMINDERS: [string, Record<string, unknown>, string][] = [
  ['reminder', { what: 'call Jo', when: 'tomorrow at 8pm' }, 'Remind me tomorrow at 9 am to call Jo'],
  ['reminder', { what: 'call Jo', when: 'Friday 25 December 2026 at 5:10pm' }, 'Remind me on Friday to call Jo'],
  ['reminder', { what: 'water the plants', when: 'at 7pm', repeat: 'weekly' }, 'Remind me every Tuesday at 8pm to water the plants'],
  ['reminder', { what: 'pay rent', when: 'on the 1st at 9am', repeat: 'monthly', until: '30 June' }, 'Remind me to pay rent on the 1st of every month at 9am until 30 June'],
  ['todo_list', { do: 'add', title: 'eggs', when: 'tomorrow' }, 'Put eggs on my list for tomorrow'],
]; // prettier-ignore

it.each(REMINDERS)('%s: the card shows what is kept (%j)', async (tool, args, question) => {
  const { card, out } = await tapped(tool, args, question);
  if (out?.kind !== 'rules' || !out.set) throw new Error(JSON.stringify(out));
  expect(card).toContain(fullTime(out.set.dueAt!, out.set.allDay));
  expect(card).toContain(out.set.title);
  // No other clock time or day of the call's own beside it.
  expect(card.match(/\d{4}/g)).toHaveLength(args.until ? 2 : 1);
});

it('a reminder kept from the card is the value worked out before it, not a second reading', () => {
  const [set] = remindersToSet(...REMINDERS[0], NOW);
  expect(new Date(set.dueAt!)).toEqual(new Date(2026, 11, 23, 9, 0));
});

it('a time gone by while the card waited is asked for', async () => {
  const q = 'Remind me in 1 minute to stretch';
  const run = runTool('reminder', { what: 'stretch', when: 'in 1 minute' }, q, { log: () => {}, now: NOW }, NOW); // prettier-ignore
  await new Promise((r) => setTimeout(r, 20));
  const card = notices.all.find((n) => n.actions?.some((a) => a.id === 'allow'))!;
  const later = Date.now() + 90_000;
  const clock = jest.spyOn(Date, 'now').mockReturnValue(later);
  notices.act(card.key, 'allow', later);
  const out = await run;
  clock.mockRestore();
  expect(out).toMatchObject({ kind: 'reply', text: expect.stringContaining('has passed') });
});

it('alarm: the card shows the time the clock app gets', async () => {
  const { card } = await tapped('alarm', { do: 'set', time: '06:30' }, 'Wake me at 6:30');
  const [hour, minute] = setAlarm.mock.calls.at(-1)! as unknown as [number, number];
  const rings = new Date(2026, 11, 23, hour, minute);
  expect(card).toContain(`${String(hour).padStart(2, '0')}:${minute}`);
  expect(card).toContain(rings.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' }));
});

it('repeating alarm: the card shows the days and the first day it rings', async () => {
  // The first ring counts from the phone's own clock: with the real one this failed from
  // 25 December 2026 on.
  jest.useFakeTimers({ now: NOW, advanceTimers: true });
  const { card } = await tapped('alarm', { do: 'set', time: '06:30', days: 'friday' }, 'Wake me at 6:30 every Friday'); // prettier-ignore
  jest.useRealTimers();
  expect(setAlarm.mock.calls.at(-1)).toEqual([6, 30, '', [5]]);
  expect(card).toMatch(/Friday; first Friday, December 25, 2026, 6:30/);
});

it('a reminder whose day word was not understood says on the card that it has no day', async () => {
  const { card, out } = await tapped('reminder', { what: 'şişeleri götür' }, 'Yarın şişeleri götürmemi hatırlat'); // prettier-ignore
  expect(out).toMatchObject({ kind: 'rules', set: { dueAt: null } });
  expect(card).toContain('no day or time, so I won’t remind you');
});

it('event: the card shows the start and the end that are saved', async () => {
  const start = new Date(2026, 11, 30, 15, 0).getTime();
  const p = await planIntent({ type: 'event', title: 'Dentist', start, end: start + 45 * 60_000, allDay: false } as never, NOW); // prettier-ignore
  if (p?.kind !== 'draft') throw new Error();
  const shown = draftTime(drafts.get(p.draft.id)!);
  await runAction(p.draft.id);
  expect(shown.startsWith(fullTime(mockSaved.at(-1)!.start, false))).toBe(true);
  expect(shown).toMatch(/^Wednesday, December 30, 2026, 3:00.PM – 3:45.PM$/);
  expect(mockSaved.at(-1)!.end).toBe(start + 45 * 60_000);
});

it('scheduled message: the card shows the time it is kept for', async () => {
  const at = Date.now() + 3 * 86_400_000;
  const p = scheduleDraft(await planIntent({ type: 'message', name: 'Sam Taylor', text: 'hi', app: 'auto' }, NOW), at); // prettier-ignore
  if (p?.kind !== 'draft') throw new Error();
  const shown = draftTime(drafts.get(p.draft.id)!);
  await runAction(p.draft.id);
  expect(shown).toBe(fullTime(JSON.parse(mockQueued.at(-1)!).scheduledAt, false));
});
