/**
 * Requests about the phone's notifications reach the notifications tool whatever the sorter
 * picked (fix/snooze-routing): the told check's third letter beside another tool's card with
 * the narrow question about notifications agreeing, the look's letter before a plain answer, the recap's limit, and no pass more on the way of
 * an alarm. The requests here are made up.
 */
import { planToolLines } from '@/engine/agent-logic';
import { parseCareCheck, parseTold } from '@/engine/care-logic';
import { decideRequest } from '@/engine/decide';
import { pickedLine } from '@/engine/decide-logic';

/** The sorter's words in turn (the last one stays), and each narrow pass's letter. */
const mock = {
  sorter: ['answer'],
  told: 'A',
  look: 'B',
  asked: 'A',
  routine: 'A',
  notified: 'B',
  deleted: 'A',
};
const mockSeen: string[] = [];
const mockDeleteSystem = () =>
  jest.requireActual<typeof import('@/engine/decide-logic')>('@/engine/decide-logic').DELETE_SYSTEM;
jest.mock('@/engine/llm', () => ({
  askLlm: async (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    const said = (kind: string, text: string) => {
      mockSeen.push(kind);
      return { text };
    };
    if (system.includes('What does it ask for?')) return said('routine', mock.routine);
    if (system.includes('is about, with one letter')) return said('notified', mock.notified);
    if (system === mockDeleteSystem()) return said('delete', mock.deleted);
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
  Object.assign(mock, {
    sorter: ['answer'],
    told: 'A',
    look: 'B',
    asked: 'A',
    routine: 'A',
    notified: 'B',
  });
});

describe('a request about notifications the sorter gave another tool', () => {
  it.each(['alarm', 'timer', 'reminder', 'phone_setting', 'app_setting', 'message'])(
    'goes from %s to the notifications tool when two readings agree',
    async (picked) => {
      Object.assign(mock, { sorter: [picked], told: 'C', notified: 'A' });
      const r = await decideRequest('ein paar Minuten nichts mehr von der App', {});
      expect(tool(r.decision)).toBe('missed');
      expect(mockSeen).toEqual(['sorter', 'told', 'notified']);
      // The question about notifications does not agree: the pick stands.
      Object.assign(mock, { sorter: [picked], notified: 'B' });
      expect(tool((await decideRequest('noch mal zehn Minuten', {})).decision)).toBe(picked);
    },
  );

  it('does so beside the card in the app, where the check waits', async () => {
    Object.assign(mock, { sorter: ['alarm'], told: 'C', notified: 'A' });
    const r = await decideRequest('nichts mehr von allen Apps', { defer: true });
    expect(tool(r.decision)).toBe('alarm');
    expect(tool((await r.confirm!()).decision)).toBe('missed');
    expect(mockSeen).toEqual(['sorter', 'told', 'notified']);
  });

  it('leaves an alarm, a timer or a routine theirs, with no pass more', async () => {
    mock.sorter = ['alarm'];
    expect(tool((await decideRequest('noch fünf Minuten', {})).decision)).toBe('alarm');
    expect(mockSeen).toEqual(['sorter', 'told']);
    // The routine pass has read the request against both: its routine stands.
    Object.assign(mock, { sorter: ['routine'], told: 'C', notified: 'A' });
    expect(tool((await decideRequest('jeden Abend vorlesen', {})).decision)).toBe('routine');
  });

  it('never clears notifications for a delete of what Sidekick keeps', async () => {
    Object.assign(mock, { sorter: ['delete_event'], deleted: 'G', told: 'C', notified: 'A' });
    const r = await decideRequest('alles von gestern Abend löschen', {});
    expect(tool(r.decision)).toBe('app_setting');
    expect(mockSeen).not.toContain('notified');
  });

  it('is not turned into a smart-home command where there is no smart home', async () => {
    mock.sorter = ['phone_setting'];
    const r = await decideRequest('Mute the kitchen lamp for 30 minutes', {});
    expect(tool(r.decision)).toBe('phone_setting');
  });
});

describe('the notifications tool, once picked', () => {
  it('stands by the question about it, in place of the pick check', async () => {
    Object.assign(mock, { sorter: ['missed'], notified: 'A', asked: 'C' });
    const r = await decideRequest('alles von der Mail-App zehn Minuten weg', {});
    expect(tool(r.decision)).toBe('missed');
    expect(mockSeen).toEqual(['sorter', 'notified']);
  });

  it('is still checked when the message is about something else', async () => {
    Object.assign(mock, { sorter: ['missed'], notified: 'B', asked: 'C' });
    const r = await decideRequest('lösch die Anrufliste', {});
    expect(r.decision).toMatchObject({ kind: 'answer', cannot: expect.any(String) });
  });
});

describe('with the phone’s screen readable, or another tool that cannot', () => {
  it('goes from the screen tool by its limit, with no second sort', async () => {
    expect(pickedLine({ kind: 'do', tool: 'screen_text' })).toMatch(/it cannot mute, put off/);
    Object.assign(mock, { sorter: ['screen_text'], asked: 'C', notified: 'A' });
    const r = await decideRequest('nichts von der App bis morgen', {
      device: { screen: true } as never,
    });
    expect(tool(r.decision)).toBe('missed');
    expect(mockSeen.filter((x) => x === 'sorter')).toHaveLength(1);
  });

  it('is judged by its own question when the sort again names it', async () => {
    Object.assign(mock, { sorter: ['read_messages', 'missed'], asked: 'C', notified: 'A' });
    const r = await decideRequest('nichts von der App bis morgen', {});
    expect(tool(r.decision)).toBe('missed');
    expect(mockSeen).toEqual(['sorter', 'asked', 'sorter', 'notified']);
  });
});

describe('what is not about notifications never gets there on a hint', () => {
  it('a place, words just heard, poor sight: their own question says no, the pick stands', async () => {
    // C: not the notifications; D: a difficulty told.
    for (const notified of ['C', 'D']) {
      for (const picked of ['location', 'recap', 'repeat']) {
        Object.assign(mock, { sorter: [picked], told: 'C', notified });
        expect(tool((await decideRequest('wo war das noch', {})).decision)).toBe(picked);
      }
      for (const word of ['answer', 'memory']) {
        Object.assign(mock, { sorter: [word], look: 'N', notified });
        expect((await decideRequest('was war das eben', {})).decision.kind).toBe('answer');
      }
    }
  });
  it("nor by another tool's limit, which names it", async () => {
    for (const picked of ['recap', 'screen_text']) {
      Object.assign(mock, { sorter: [picked], asked: 'C', notified: 'D' });
      const r = await decideRequest('ich entziffere das alles nicht mehr', {
        device: { screen: true } as never,
      });
      expect(r.decision.kind).toBe('answer');
      expect(r.decision).not.toHaveProperty('cannot');
    }
  });
  it('nor by the sort again, which the pick check no longer lets through', async () => {
    Object.assign(mock, { sorter: ['read_messages', 'missed'], asked: 'C', notified: 'D' });
    const r = await decideRequest('ich entziffere das alles nicht mehr', {});
    expect(r.decision.kind).toBe('answer');
    expect(mockSeen.slice(0, 4)).toEqual(['sorter', 'asked', 'sorter', 'notified']);
  });
});

describe('what came in', () => {
  it('goes from a recap to the notifications, with no second sort', async () => {
    Object.assign(mock, { sorter: ['recap'], asked: 'C', notified: 'A' });
    expect(pickedLine({ kind: 'do', tool: 'recap' })).toMatch(/it cannot say what came in/);
    expect(tool((await decideRequest('was war los?', {})).decision)).toBe('missed');
    expect(mockSeen).toEqual(['sorter', 'asked', 'notified']);
  });

  it('goes from a plain answer or memory by the second look', async () => {
    for (const word of ['answer', 'memory']) {
      Object.assign(mock, { sorter: [word], look: 'N', notified: 'A' });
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
