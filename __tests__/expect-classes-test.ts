/**
 * The classes the expect bench found still failing (docs/requirements.yml app-expect-failures),
 * each fixed in the app's own structure, never by the request's words: a sum over a column of
 * text, a call with nobody named, an answer that claims an action the pick never ran, and a camera
 * pick for a reply about the picture just shown. The model is a stub; requests are made up.
 */
import { cameraPickAnswersChatPhoto } from '@/engine/chat-photo-follow';
import { fillCall } from '@/engine/fill-call';
import { answerSheetQuestion, numbersFor } from '@/engine/sheet-query';
import { toolByName } from '@/engine/tools-logic';
import { noActionNote } from '@/engine/undo-logic';
import { csvSheet } from '@/files/sheet';

const now = new Date(2026, 10, 28, 10, 0);

describe('a sum needs a column of numbers', () => {
  const costs = [csvSheet('Team,Cost\nRed,10\nBlue,4\nRed,2.5\nGreen,7', 'Costs', false)];

  it('the group column named as "of" is the sheet’s one column of numbers', () => {
    const args: Record<string, unknown> = { group_by: 'Team', of: 'Team', aggregate: 'sum' };
    expect(numbersFor(args, costs[0])).toBeNull();
    expect(args.of).toBe('Cost');
  });

  it('a count, a column of numbers, or a formula of the model’s own is left as written', () => {
    const count = { group_by: 'Team', of: 'Team', aggregate: 'count' };
    expect(numbersFor(count, costs[0])).toBeNull();
    expect(count.of).toBe('Team');
    const sum = { of: 'Cost', aggregate: 'sum' };
    expect(numbersFor(sum, costs[0])).toBeNull();
    expect(sum.of).toBe('Cost');
    const own = { of: 'Team', formula: '=COUNTA([Team])' };
    expect(numbersFor(own, costs[0])).toBeNull();
    expect(own.of).toBe('Team');
  });

  it('with several columns of numbers, the reason goes to the retry', () => {
    const two = csvSheet('Team,Cost,Hours\nRed,10,2\nBlue,4,3', 'Two', false);
    const args = { group_by: 'Team', of: 'Team', aggregate: 'average' };
    expect(numbersFor(args, two)).toMatch(/holds no numbers/);
  });

  it('a value of a column given as "of" is that group’s total', async () => {
    const replies = ['{"of": "Green", "aggregate": "sum"}'];
    const r = await answerSheetQuestion('And green?', costs, 0, async () => replies.shift() ?? '');
    expect(r.kind).toBe('answer');
    expect('text' in r ? r.text : '').toMatch(/\b7\b/);
  });

  it('a follow-up filled with the group column as "of" still gets each group’s total', async () => {
    const replies = ['{"group_by": "Team", "of": "Team", "aggregate": "sum"}'];
    const r = await answerSheetQuestion(
      'And the blue team?',
      costs,
      0,
      async () => replies.shift() ?? '',
      now,
      { q: 'Total for the red team?', a: 'Red: 12.5' },
    );
    expect(r.kind).toBe('answer');
    const text = 'text' in r ? r.text : '';
    expect(text).toMatch(/Blue: 4\b/);
    expect(text).not.toMatch(/Blue: 0\b/);
  });
});

describe('a call with nobody named', () => {
  it('the call tool names call_back as its sibling, a tool that takes no arguments', () => {
    const sibling = toolByName('call')!.noTarget!;
    expect(sibling).toBe('call_back');
    expect(Object.keys(toolByName(sibling)!.args)).toEqual([]);
  });

  it('declined by the argument pass: the sibling acts', async () => {
    const g = await fillCall('Ring whoever that was', 'call', {
      now,
      ask: async () => '{"none":true}',
    });
    expect(g).toMatchObject({ tool: 'call_back', args: {} });
  });

  it('the person left out after the retry: the sibling acts', async () => {
    const g = await fillCall('Ring whoever that was', 'call', { now, ask: async () => '{}' });
    expect(g).toMatchObject({ tool: 'call_back', args: {} });
  });

  it('a person named stays a call to them', async () => {
    const g = await fillCall('Ring Priya', 'call', { now, ask: async () => '{"to":"Priya"}' });
    expect(g).toMatchObject({ tool: 'call', args: { to: 'Priya' } });
  });

  it('a tool with no sibling still declines', async () => {
    const g = await fillCall('Text nobody', 'message', { now, ask: async () => '{"none":true}' });
    expect(g?.tool).toBe('none');
  });
});

describe('an answer after an action that did not run', () => {
  it('is told nothing was done, with no action in the recent list', () => {
    expect(noActionNote([], 1_000, false, true)).toMatch(/No action .* was carried out/);
    expect(noActionNote([], 1_000, false, false)).toBe('');
    expect(noActionNote([], 1_000, true, true)).toBe('');
  });
});

describe('a camera pick for a reply about the picture just shown', () => {
  const base = {
    continuesChat: true,
    usedPicture: true,
    pictureKept: true,
    photoNow: false,
    liveCamera: false,
    isolated: false,
  };

  it('is answered from that picture', () => {
    for (const tool of ['look_now', 'look', 'last_photo'])
      expect(cameraPickAnswersChatPhoto(tool, base)).toBe(true);
  });

  it('stays the camera when the camera is live, it is a new request, or no picture is kept', () => {
    expect(cameraPickAnswersChatPhoto('look_now', { ...base, liveCamera: true })).toBe(false);
    expect(cameraPickAnswersChatPhoto('look_now', { ...base, continuesChat: false })).toBe(false);
    expect(cameraPickAnswersChatPhoto('look_now', { ...base, pictureKept: false })).toBe(false);
    expect(cameraPickAnswersChatPhoto('look_now', { ...base, asksToSee: true })).toBe(false);
  });

  it('leaves every other tool alone', () => {
    expect(cameraPickAnswersChatPhoto('timer', base)).toBe(false);
    expect(cameraPickAnswersChatPhoto(null, base)).toBe(false);
  });
});
