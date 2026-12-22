/**
 * Requests about the phone's notifications reach the notifications tool whatever the sorter
 * picked (fix/snooze-routing): the told check's third letter beside another tool's card, the
 * second look's letter before a plain answer, the recap's limit, and no pass more on the way of
 * an alarm. The requests here are made up.
 */
import { planToolLines } from '@/engine/agent-logic';
import { parseCareCheck, parseTold } from '@/engine/care-logic';
import { decideRequest } from '@/engine/decide';
import { pickedLine } from '@/engine/decide-logic';

/** The sorter's words in turn (the last one stays), and each narrow pass's letter. */
const mock = { sorter: ['answer'], told: 'A', look: 'B', asked: 'A', routine: 'A' };
const mockSeen: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    const said = (kind: string, text: string) => {
      mockSeen.push(kind);
      return { text };
    };
    if (system.includes('What does it ask for?')) return said('routine', mock.routine);
    if (system.startsWith('You check the choice')) return said('asked', mock.asked);
    if (system.startsWith('You read one message')) return said('look', mock.look);
    if (system.startsWith('You tell whether')) return said('told', mock.told);
    if (system.startsWith('You sort requests'))
      return said('sorter', mock.sorter.length > 1 ? mock.sorter.shift()! : mock.sorter[0]);
    return said('other', 'B');
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const tool = (d: { kind: string; tool?: string }) => (d.kind === 'do' ? d.tool : d.kind);
beforeEach(() => {
  mockSeen.length = 0;
  Object.assign(mock, { sorter: ['answer'], told: 'A', look: 'B', asked: 'A', routine: 'A' });
});

describe('a request about notifications the sorter gave another tool', () => {
  it.each(['alarm', 'timer', 'reminder', 'phone_setting', 'app_setting', 'message'])(
    'goes from %s to the notifications tool by the check asked anyway',
    async (picked) => {
      Object.assign(mock, { sorter: [picked], told: 'C' });
      const r = await decideRequest('ein paar Minuten nichts mehr von der App', {});
      expect(tool(r.decision)).toBe('missed');
      expect(mockSeen).toEqual(['sorter', 'told']);
    },
  );

  it('does so beside the card in the app, where the check waits', async () => {
    Object.assign(mock, { sorter: ['alarm'], told: 'C' });
    const r = await decideRequest('nichts mehr von allen Apps', { defer: true });
    expect(tool(r.decision)).toBe('alarm');
    expect(tool((await r.confirm!()).decision)).toBe('missed');
    expect(mockSeen).toEqual(['sorter', 'told']);
  });

  it('leaves an alarm, a timer or a routine theirs, with no pass more', async () => {
    mock.sorter = ['alarm'];
    expect(tool((await decideRequest('noch fünf Minuten', {})).decision)).toBe('alarm');
    expect(mockSeen).toEqual(['sorter', 'told']);
    // The routine pass has read the request against both: its routine stands.
    Object.assign(mock, { sorter: ['routine'], told: 'C' });
    expect(tool((await decideRequest('jeden Abend vorlesen', {})).decision)).toBe('routine');
  });

  it('is not turned into a smart-home command where there is no smart home', async () => {
    mock.sorter = ['phone_setting'];
    const r = await decideRequest('Mute the kitchen lamp for 30 minutes', {});
    expect(tool(r.decision)).toBe('phone_setting');
  });
});

describe('the notifications tool, once picked', () => {
  it('stands by the told check, in place of the pick check', async () => {
    Object.assign(mock, { sorter: ['missed'], told: 'C', asked: 'C' });
    const r = await decideRequest('alles von der Mail-App zehn Minuten weg', {});
    expect(tool(r.decision)).toBe('missed');
    expect(mockSeen).toEqual(['sorter', 'told']);
  });

  it('is still checked when the message is about something else', async () => {
    Object.assign(mock, { sorter: ['missed'], told: 'A', asked: 'C' });
    const r = await decideRequest('lösch die Anrufliste', {});
    expect(r.decision).toMatchObject({ kind: 'answer', cannot: expect.any(String) });
  });
});

describe('what came in', () => {
  it('goes from a recap to the notifications, with no second sort', async () => {
    Object.assign(mock, { sorter: ['recap'], asked: 'C' });
    expect(pickedLine({ kind: 'do', tool: 'recap' })).toMatch(/it cannot say what came in/);
    expect(tool((await decideRequest('was war los?', {})).decision)).toBe('missed');
    expect(mockSeen).toEqual(['sorter', 'asked']);
  });

  it('goes from a plain answer or memory by the second look', async () => {
    for (const word of ['answer', 'memory']) {
      Object.assign(mock, { sorter: [word], look: 'N' });
      expect(tool((await decideRequest('was war los?', {})).decision)).toBe('missed');
    }
  });
});

it('reads the letters, and names the tool to the plan', () => {
  expect(parseTold('C')).toBe('notifications');
  expect(parseTold('B')).toBe(true);
  expect(parseTold('A')).toBe(false);
  expect(parseCareCheck('N')).toBe('notifications');
  expect(planToolLines()).toContain('missed: notifications: read, clear, snooze');
});
