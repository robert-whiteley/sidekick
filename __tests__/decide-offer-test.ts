/**
 * What the sorter is offered follows app state (decide.ts): edit_photo (with erase and upscale)
 * only with a photo, draft only while one waits; research and make_picture always (make_picture's
 * answer says when the picture model is missing or the phone can't draw). The kept system prompt
 * reads the same in every state (it is read in once, at load): a rare state's tools come as lines
 * with the request, and a pick of a tool that can't act now is answered.
 */
import { decideRequest } from '@/engine/decide';
import {
  ASKED_SYSTEM,
  DECIDE_TOOLS,
  parseAsked,
  pickedLine,
  FILE_STATE,
  coldSorterSystem,
  DELETE_KINDS,
  DELETE_SYSTEM,
  keptTools,
  parseDeleteKind,
  sorterLabel,
  sorterSystem,
  sortBudgetTokens,
} from '@/engine/decide-logic';
import { tokensOf } from '@/engine/conversation';
import { TOOLS } from '@/engine/tools-logic';

const mockAsk = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
/** The kept sorter prompt isn't read in yet (llm.ts sidePromptCold). */
const mockCold = { on: false };
/** The check that the message asks for the pick (ASKED_SYSTEM) is counted apart: it says yes. */
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
/** The second look at a plain answer (care-logic.ts CARE_CHECK_SYSTEM) is counted apart: nothing found. */
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) =>
    // What the message tells Sidekick to do (act-logic.ts), before an answer in words: nothing.
    (a[3] as { system?: string } | undefined)?.system?.includes(
      'A: it tells the assistant to forget',
    )
      ? Promise.resolve({ text: 'N' })
      : (a[3] as { system?: string } | undefined)?.system?.startsWith('You check the choice')
        ? mockChecked(...a)
        : (a[3] as { system?: string } | undefined)?.system?.startsWith('You read one message')
          ? mockLooked(...a)
          : // The narrow question whether anything is asked to be done (care-logic.ts TOLD_SYSTEM).
            (a[3] as { system?: string } | undefined)?.system?.startsWith('You tell whether')
            ? Promise.resolve({ text: 'A' })
            : mockAsk(...a),
  sidePromptCold: () => mockCold.on,
  sidePromptState: () => (mockCold.on ? 'none' : 'kept'),
}));

type Opts = Parameters<typeof decideRequest>[1];
const systemFor = async (opts: Opts) => {
  mockAsk.mockClear();
  await decideRequest('make the background white', opts);
  return (mockAsk.mock.calls[0][3] as { system: string }).system;
};
/** The system prompt and the request's own lines together: everything the sorter reads. */
const offerFor = async (opts: Opts) => {
  mockAsk.mockClear();
  await decideRequest('make the background white', opts);
  return `${(mockAsk.mock.calls[0][3] as { system: string }).system}\n${mockAsk.mock.calls[0][0] as string}`;
};
/** The decision when the model's word is [word]. */
const pickFor = async (word: string, opts: Opts) => {
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: word });
  return (await decideRequest('What is this?', opts)).decision;
};

test('the kept system prompt is the same in every state of the app', async () => {
  const plain = await systemFor({});
  for (const opts of [
    { photo: true },
    { draftOpen: true },
    { file: true },
    { device: { found: true, answer: true, screen: true, cameraOn: true } },
    { photo: true, device: { screen: true } },
  ])
    expect(await systemFor(opts)).toBe(plain);
  expect(await systemFor({ smartHome: true })).toMatch(/^smart_home: /m);
  expect(plain).not.toMatch(/^smart_home: /m);
});

test('edit_photo only with a photo, draft only with a draft, research always', async () => {
  const plain = await offerFor({});
  expect(plain).not.toMatch(/^edit_photo: /m);
  expect(plain).not.toMatch(/^draft: /m);
  expect(plain).toMatch(/^research: /m);
  expect(await offerFor({ photo: true })).toMatch(/^edit_photo: /m);
  // Never told to the sorter: the message is read against the draft after the pick.
  expect(await offerFor({ draftOpen: true })).not.toMatch(/^draft: /m);
  expect(await pickFor('edit_photo', {})).toEqual({ kind: 'answer' });
  expect(await pickFor('edit_photo', { photo: true })).toMatchObject({ tool: 'edit_photo' });
});

test('lens_search (Google Lens) is offered only with a photo', async () => {
  expect(await offerFor({})).not.toMatch(/^lens_search: /m);
  expect(await offerFor({ photo: true })).toMatch(/^lens_search: .*Google Lens/m);
  expect(await pickFor('lens_search', {})).toEqual({ kind: 'answer' });
  expect(await pickFor('lens_search', { photo: true })).toMatchObject({ tool: 'lens_search' });
});

test('card acts only from its own pass, asked first while a confirmation card waits', async () => {
  const words = 'Delete 1 reminder from Sidekick: “water the test plants”? This can’t be undone.';
  const card = { text: words, question: 'Delete the reminder to water the test plants' };
  // The sorter's kept prompt reads the same with a card or without (asked after the card's
  // pass, whose default reply here is not A or B).
  mockAsk.mockClear();
  await decideRequest('make the background white', { card });
  expect(mockAsk.mock.calls.at(-1)![3]).toMatchObject({ system: await systemFor({}) });
  expect(await pickFor('card', {})).toEqual({ kind: 'answer' });
  // With a last exchange too: the card's own pass reads the card's words and the request that
  // made it, and its yes (A) answers the card; neither the reply pass (which ran first, 1.3 s
  // on a Pixel 5 in front of the card's answer, 22 Dec) nor the sorter is asked.
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'A' });
  const r = await decideRequest('Yes.', {
    card,
    previous: { q: 'Turn on online lookup', a: 'Done: turn on online lookup.' },
  });
  expect(r).toMatchObject({
    follow: false,
    decision: { kind: 'do', tool: 'card', args: { do: 'yes' } },
  });
  expect(r.decision).not.toHaveProperty('previous');
  expect(mockAsk).toHaveBeenCalledTimes(1);
  expect(mockAsk.mock.calls[0][0] as string).toContain(words);
  expect(mockAsk.mock.calls[0][0] as string).toContain(card.question);
  // A request about something else: the card's pass, then the reply pass, then the sorter.
  mockAsk.mockClear();
  mockAsk
    .mockResolvedValueOnce({ text: 'C' })
    .mockResolvedValueOnce({ text: 'B' })
    .mockResolvedValueOnce({ text: 'timer' });
  const other = await decideRequest('Stell einen Timer auf fünf Minuten', {
    card,
    previous: { q: 'Turn on online lookup', a: 'Done: turn on online lookup.' },
  });
  expect(other.decision).toMatchObject({ kind: 'do', tool: 'timer' });
  expect(mockAsk.mock.calls.map((c) => (c[3] as { pass?: string }).pass)).toEqual([
    'card',
    'reply',
    'sorter',
  ]);
  // No (B).
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'B' });
  expect((await decideRequest('Nein', { card })).decision).toEqual({
    kind: 'do',
    tool: 'card',
    args: { do: 'no' },
  });
});

test('a request about something else, with a card waiting, is sorted as if none waited', async () => {
  const card = { text: 'Delete 1 reminder: “water the test plants”?', question: 'Delete it' };
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'C' }).mockResolvedValueOnce({ text: 'todo_list' });
  const r = await decideRequest('Delete my reminder to call the bank', { card });
  expect(r.decision).toEqual({ kind: 'do', tool: 'todo_list' });
  // Sorted without the card: not said in the request, and card can't be picked.
  expect(mockAsk.mock.calls[1][0]).toBe('Request: Delete my reminder to call the bank');
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'C' }).mockResolvedValueOnce({ text: 'card' });
  expect((await decideRequest('Delete my reminder', { card })).decision).toEqual({
    kind: 'answer',
  });
  // A reply that can't be read is not a yes.
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'hmm' }).mockResolvedValueOnce({ text: 'timer' });
  expect((await decideRequest('Set a timer for 5 minutes', { card })).decision).toEqual({
    kind: 'do',
    tool: 'timer',
  });
});

describe('what a delete request deletes (asked after the sorter picks delete_event)', () => {
  test('the kind the model names goes to that kind’s own tool', async () => {
    mockAsk.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'delete_event' }).mockResolvedValueOnce({ text: 'B' });
    const r = await decideRequest('Delete my reminder to call the bank');
    expect(r.decision).toEqual({ kind: 'do', tool: 'todo_list' });
    expect(r.reply).toBe('delete_event > todo_list');
    const [prompt, , , o] = mockAsk.mock.calls[1] as [string, null, unknown, { system: string }];
    expect(prompt).toContain('Request: "Delete my reminder to call the bank"');
    expect(o.system).toBe(DELETE_SYSTEM);
  });

  test('a calendar event, something else or an unread reply stays with delete_event', async () => {
    for (const said of ['A', 'I', 'hmm', '']) {
      mockAsk.mockClear();
      mockAsk.mockResolvedValueOnce({ text: 'delete_event' }).mockResolvedValueOnce({ text: said });
      const r = await decideRequest('Delete my dentist appointment on Friday');
      expect(r.decision).toEqual({ kind: 'do', tool: 'delete_event' });
    }
  });

  test('with a card waiting and the request about something else, it is asked too', async () => {
    const card = { text: 'Delete 1 reminder: “water the test plants”?', question: 'Delete it' };
    mockAsk.mockClear();
    mockAsk
      .mockResolvedValueOnce({ text: 'C' })
      .mockResolvedValueOnce({ text: 'delete_event' })
      .mockResolvedValueOnce({ text: 'B' });
    const r = await decideRequest('Delete my reminder to call the bank', { card });
    expect(r.decision).toEqual({ kind: 'do', tool: 'todo_list' });
  });

  test('not asked for another tool, a reply to the last exchange or several things', async () => {
    mockAsk.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'todo_list' });
    await decideRequest('Delete the reminder about the dentist');
    expect(mockAsk).toHaveBeenCalledTimes(1);
    mockAsk.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'A' }).mockResolvedValueOnce({ text: 'delete_event' });
    const r = await decideRequest('delete it', { previous: { q: 'When is yoga?', a: 'At 6.' } });
    expect(mockAsk).toHaveBeenCalledTimes(2);
    expect(r.decision).toMatchObject({ tool: 'delete_event' });
    mockAsk.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'delete_event, timer' });
    await decideRequest('Cancel my 3pm meeting and set a timer for 5 minutes');
    expect(mockAsk).toHaveBeenCalledTimes(1);
  });

  test('every kind is a catalog tool, said once in a short prompt', () => {
    for (const [letter, tool] of DELETE_KINDS) {
      if (tool) expect(TOOLS.some((t) => t.name === tool)).toBe(true);
      expect(parseDeleteKind(` ${letter}.`)).toBe(tool);
    }
    expect(parseDeleteKind('B: a reminder')).toBe('todo_list');
    expect(parseDeleteKind('Bank')).toBeNull();
    expect(DELETE_SYSTEM.length).toBeLessThanOrEqual(1000);
  });
});

test('a heard request given a word for several things is sorted again without its name', async () => {
  const heard = { line: "Sidekick, what's the weather tomorrow?", voice: 'unknown' as const };
  mockAsk.mockClear();
  mockAsk
    .mockResolvedValueOnce({ text: 'answer, weather' })
    .mockResolvedValueOnce({ text: 'weather' });
  const r = await decideRequest("what's the weather tomorrow?", { heard });
  expect(r.decision).toEqual({ kind: 'do', tool: 'weather' });
  expect(r.several).toBe(false);
  expect(mockAsk.mock.calls[1][0]).toBe("Request: what's the weather tomorrow?");
  // One word, or ignore: sorted once.
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'ignore' });
  expect((await decideRequest('x', { heard })).decision).toEqual({ kind: 'ignore' });
  expect(mockAsk).toHaveBeenCalledTimes(1);
});

test('make_picture is always offered, so a drawing request never becomes a web search', async () => {
  expect(await systemFor({})).toMatch(/^make_picture: /m);
  expect(await systemFor({ photo: true })).toMatch(/^make_picture: /m);
});

test('erase and upscale come only with a photo (as edit_photo ops)', async () => {
  expect(await offerFor({})).not.toMatch(/erase|upscale/);
  const withPhoto = await offerFor({ photo: true });
  expect(withPhoto).toMatch(/^edit_photo: .*erase .*upscale/m);
});

test('the sorter is told when a photo comes with the request (from app state, not the words)', async () => {
  mockAsk.mockClear();
  await decideRequest('What is this?', { photo: true });
  expect(mockAsk.mock.calls[0][0]).toMatch(/\nRequest \(with a photo\): What is this\?$/);
  expect(mockAsk.mock.calls[0][0]).toMatch(/^Also for this request:\nedit_photo: /);
  expect((mockAsk.mock.calls[0][3] as { system: string }).system).toMatch(
    /questions about a photo or file that comes with the request/,
  );
  mockAsk.mockClear();
  await decideRequest('What is this?');
  expect(mockAsk.mock.calls[0][0]).toBe('Request: What is this?');
});

test('the sorter is told when a file is attached, so a setting request is still a tool', async () => {
  mockAsk.mockClear();
  await decideRequest('turn off spoken answers', { file: true });
  expect(mockAsk.mock.calls[0][0]).toBe(`Request (${FILE_STATE}): turn off spoken answers`);
  expect((mockAsk.mock.calls[0][3] as { system: string }).system).toMatch(/^app_setting: /m);
});

test('with a file attached, the phone search is not offered: the question is about that file', async () => {
  expect(await pickFor('find_on_phone', {})).toMatchObject({ tool: 'find_on_phone' });
  expect(await pickFor('find_on_phone', { file: true })).toEqual({ kind: 'answer' });
  expect(await pickFor('app_setting', { file: true })).toMatchObject({ tool: 'app_setting' });
});

// The emulator flows: "What is in this file?" and CSV, slides and ZIP questions went to scan, an
// Excel total to calculate.
test('with a file attached, tools reading the camera, the phone or a typed sum are not offered', async () => {
  for (const t of [
    'scan',
    'camera',
    'camera_app',
    'watch',
    'calculate',
    'convert',
    'clipboard',
    'recap',
  ])
    expect(await pickFor(t, { file: true, device: { answer: true } })).toEqual({ kind: 'answer' });
  // save_as stays: "turn this into slides" makes a file from the attached one.
  for (const t of ['app_setting', 'message', 'alarm', 'timer', 'translate', 'save_as'])
    expect(await pickFor(t, { file: true })).toMatchObject({ tool: t });
  expect(await pickFor('scan', {})).toMatchObject({ tool: 'scan' });
  expect(await pickFor('calculate', {})).toMatchObject({ tool: 'calculate' });
});

test('a reply to the last exchange: sorted with it, and the tool gets that exchange', async () => {
  const previous = { q: 'Text Tom I am late', a: 'Sent to Tom: I am late.' };
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'A' }).mockResolvedValueOnce({ text: 'message' });
  const r = await decideRequest('send that to Sarah as well', { previous });
  expect(mockAsk.mock.calls[0][0]).toContain('Earlier exchange: I asked "Text Tom I am late"');
  expect((mockAsk.mock.calls[0][3] as { system: string }).system).toMatch(
    /^You do not answer requests/,
  );
  expect(mockAsk.mock.calls[1][0]).toContain('I asked "Text Tom I am late"');
  expect(r.decision).toEqual({ kind: 'do', tool: 'message', previous });
});

test('a request that stands alone is sorted without the last exchange', async () => {
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'B' }).mockResolvedValueOnce({ text: 'memory' });
  const r = await decideRequest('What did Tom say about the plumber?', {
    previous: { q: 'Turn on online lookup', a: 'Done.' },
  });
  expect(mockAsk.mock.calls[1][0]).toBe('Request: What did Tom say about the plumber?');
  expect(r.decision).toEqual({ kind: 'answer', memory: true });
});

test('the list of recent things goes with a reply to the last exchange, not a request of its own', async () => {
  const previous = { q: 'Capital of Peru?', a: 'Lima.' };
  const recent =
    'Recent in this chat, newest first:\n1. answer, 1 min ago: asked "Capital of Peru?"\n';
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'B' }).mockResolvedValueOnce({ text: 'answer' });
  await decideRequest('Who wrote Hamlet?', { previous, recent });
  expect(mockAsk.mock.calls[1][0]).not.toContain('Recent in this chat');
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'A' }).mockResolvedValueOnce({ text: 'answer' });
  await decideRequest('and Chile?', { previous, recent });
  expect(mockAsk.mock.calls[1][0]).toContain('Recent in this chat');
  // No exchange before it, so no reply pass: the check after the pick says whether the message
  // points back to the list, and only then is it sorted with it.
  mockAsk.mockClear();
  mockAsk
    .mockResolvedValueOnce({ text: 'answer' })
    .mockResolvedValueOnce({ text: 'earlier' })
    .mockResolvedValueOnce({ text: 'translate' });
  await decideRequest('translate that', { recent });
  expect(mockAsk.mock.calls[0][0]).not.toContain('Recent in this chat');
  expect(mockAsk.mock.calls[2][0]).toContain('Recent in this chat');
});

test('with no recent exchange there is no reply pass', async () => {
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'answer' });
  await decideRequest('yes');
  expect(mockAsk).toHaveBeenCalledTimes(1);
});

test("the reply pass keeps its own short prompt read in, next to the sorter's", async () => {
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'B' }).mockResolvedValueOnce({ text: 'answer' });
  await decideRequest('Who wrote Hamlet?', { previous: { q: 'Hi', a: 'Hello!' } });
  expect(mockAsk.mock.calls[0][3]).toMatchObject({ cacheSystem: true });
  expect(mockAsk.mock.calls[1][3]).toMatchObject({ cacheSystem: true });
  const sys = (i: number) => (mockAsk.mock.calls[i][3] as { system: string }).system;
  expect(sys(0)).not.toBe(sys(1));
});

test('look (what the live camera sees now) is offered unless a photo or file comes with the request', async () => {
  const plain = await systemFor({});
  expect(plain).toMatch(/^look_now: .*what the camera sees now/m);
  expect(plain).toMatch(/\nlook_now$/m); // its example
  expect(plain).toMatch(/^look: .*saw earlier.*not now/m);
  expect(plain).toMatch(/^watch: .*not what it sees now/m);
  for (const tool of ['look_now', 'look']) {
    expect(await pickFor(tool, { device: { cameraOn: true } })).toMatchObject({ tool });
    expect(await pickFor(tool, { photo: true })).toEqual({ kind: 'answer' });
    expect(await pickFor(tool, { file: true })).toEqual({ kind: 'answer' });
  }
});

test("the app's own data and chat have tools of their own, apart from the phone's files", async () => {
  const plain = await systemFor({});
  expect(plain).toMatch(/^find_on_phone: .*phone's own gallery.*not Sidekick's memory/m);
  expect(plain).toMatch(/^last_photo: /m);
  expect(plain).toMatch(/^show_saved: .*people/m);
  expect(plain).toMatch(/^new_chat: .*nothing saved in memory is deleted/m);
  expect(plain).toMatch(/^app_setting: .*not clearing the chat/m);
  expect(plain).toMatch(/^feedback: /m);
  expect(plain).toMatch(/^help: .*buttons, screens and features/m);
  expect(plain).toMatch(/^app_setting: .*assistant app/m);
  // With a photo sent, a question is about that photo.
  expect(await pickFor('last_photo', { photo: true })).toEqual({ kind: 'answer' });
});

test('a heard line says the camera is on too (Pixel 5, 7 Dec 2026: ignored 3 of 3 without it)', async () => {
  const heard = { line: 'Hey Sidekick, what does this sign say?', voice: 'owner' as const };
  mockAsk.mockClear();
  await decideRequest('what does this sign say?', { heard, device: { cameraOn: true } });
  expect(mockAsk.mock.calls[0][0]).toMatch(
    /Request \(heard by the microphone, in my voice, with the live camera on; .*\): Hey Sidekick, what does this sign say\?$/,
  );
  // With the camera off nothing is added.
  mockAsk.mockClear();
  await decideRequest('what does this sign say?', { heard });
  expect(mockAsk.mock.calls[0][0]).toMatch(
    /Request \(heard by the microphone, in my voice\): Hey Sidekick, what does this sign say\?$/,
  );
});

test('with the live camera on, the request says so; the kept prompt is the same', async () => {
  expect(await systemFor({ device: { cameraOn: true } })).toBe(await systemFor({}));
  mockAsk.mockClear();
  await decideRequest('What does the sign say?', { device: { cameraOn: true } });
  expect(mockAsk.mock.calls[0][0]).toMatch(
    /^Request \(with the live camera on; .*\): What does the sign say\?$/,
  );
  expect(await systemFor({})).toMatch(/^look_now: .*what a sign says/m);
  // A photo sent is what the request is about, camera or not.
  mockAsk.mockClear();
  await decideRequest('What is this?', { photo: true, device: { cameraOn: true } });
  expect(mockAsk.mock.calls[0][0]).toMatch(/Request \(with a photo\): What is this\?$/);
});

// save_as makes a file from the last answer, from new content or from what is attached.
test('repeat, the watch tools, the interpreter and save_as always act: their handler says what is wrong', async () => {
  for (const t of ['repeat', 'stop_watching', 'list_watches', 'interpreter', 'save_as']) {
    expect(await systemFor({})).toMatch(new RegExp(`^${t}: `, 'm'));
    expect(await pickFor(t, {})).toMatchObject({ tool: t });
  }
});

test('tools of a common state stay in the kept prompt, and act only in their state', async () => {
  const cases: [string, Opts][] = [
    ['file_action', { device: { found: true } }],
    ['screen_text', { photo: true, device: { screen: true } }],
  ];
  for (const [t, opts] of cases) {
    expect(await systemFor({})).toMatch(new RegExp(`^${t}: `, 'm'));
    expect(await pickFor(t, {})).toEqual({ kind: 'answer' });
    expect(await pickFor(t, opts)).toMatchObject({ tool: t });
  }
});

describe('before the kept prompt is read in after a start (vc17: the first sort took 30.9 s)', () => {
  afterEach(() => (mockCold.on = false));
  const sortTimer = async () => {
    mockAsk.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'timer' });
    const r = await decideRequest('set a timer for 5 minutes');
    return { r, o: mockAsk.mock.calls[0][3] as { system: string; cacheSystem: boolean } };
  };

  test('the short prompt is off (it routed worse): a cold request still uses the kept prompt', async () => {
    mockCold.on = true;
    const { r, o } = await sortTimer();
    expect(o.system).toBe(sorterSystem());
    expect(o.cacheSystem).toBe(true);
    expect(r.cold).toBe(false);
    expect(r.decision).toEqual({ kind: 'do', tool: 'timer' });
  });

  test('once it is read in (or being read in), the kept prompt as before', async () => {
    const { r, o } = await sortTimer();
    expect(o.system).toBe(sorterSystem());
    expect(o.cacheSystem).toBe(true);
    expect(r.cold).toBe(false);
  });

  test('the short prompt offers every tool of the kept one by name, in under half the words', () => {
    for (const smartHome of [false, true]) {
      const tools = keptTools(smartHome);
      const cold = coldSorterSystem(tools);
      for (const t of tools) expect(cold).toMatch(new RegExp(`^${t.name}(: |$)`, 'm'));
      for (const w of ['answer', 'memory', 'lookup', 'news'])
        expect(cold).toMatch(new RegExp(`^${w}: `, 'm'));
      expect(cold.length).toBeLessThan(sorterSystem(smartHome).length / 2);
    }
  });

  test('the tools for a photo still come with the request', async () => {
    mockCold.on = true;
    mockAsk.mockClear();
    await decideRequest('crop it', { photo: true });
    expect(mockAsk.mock.calls[0][0] as string).toMatch(/^edit_photo: /m);
  });
});

test('with a photo or picture sent, tools that answer from elsewhere are not offered', async () => {
  // A receipt picked with "what's the total on this receipt" went to find_on_phone (phone, vc17).
  for (const t of ['find_on_phone', 'calculate', 'scan', 'clipboard']) {
    expect(await pickFor(t, { photo: true })).toEqual({ kind: 'answer' });
    expect(await pickFor(t, { file: true })).toEqual({ kind: 'answer' });
    expect(await pickFor(t, {})).toMatchObject({ tool: t });
  }
  // A screenshot of the screen is only where the request was made: the phone's tools stay.
  expect(await pickFor('find_on_phone', { photo: true, device: { screen: true } })).toMatchObject({
    tool: 'find_on_phone',
  });
  // Phone actions stay with a photo.
  expect(await pickFor('alarm', { photo: true })).toMatchObject({ tool: 'alarm' });
  mockAsk.mockClear();
  await decideRequest("what's the total on this receipt", { photo: true });
  expect(mockAsk.mock.calls[0][0]).toMatch(
    /\nRequest \(with a photo\): what's the total on this receipt$/,
  );
});

test('the [decide] log says whether the kept sorter prompt was a hit, a wait or a miss', async () => {
  mockCold.on = false;
  expect((await decideRequest('What time is it?', {})).sorter).toBe('kept');
  mockCold.on = true;
  expect((await decideRequest('What time is it?', {})).sorter).toBe('none');
  mockCold.on = false;
  expect(sorterLabel('kept')).toBe(' (sorter prompt: hit)');
  expect(sorterLabel('reading')).toBe(' (sorter prompt: waited for its prefill)');
  expect(sorterLabel('none')).toBe(' (sorter prompt: miss, prefilled for this request)');
  expect(sorterLabel(null)).toBe('');
});

describe('a card waiting: which of its own two buttons the reply chooses (decide.ts cardAnswer)', () => {
  const card = {
    text: 'Delete 2 reminders from Sidekick: “water the test plants”, “buy soil”?',
    question: 'Delete my to-dos about the test plants',
    yes: 'Delete 2',
    no: 'Cancel',
  };
  const cardFor = async (request: string, ...words: string[]) => {
    mockAsk.mockReset();
    mockAsk.mockImplementation(async () => ({ text: 'answer' }));
    for (const w of words) mockAsk.mockResolvedValueOnce({ text: w });
    return (await decideRequest(request, { card })).decision;
  };

  it('offers the card’s two buttons by their labels', async () => {
    await cardFor('no don’t', 'B');
    const [prompt, , , opts] = mockAsk.mock.calls[0] as [string, unknown, unknown, never];
    expect(prompt).toContain('Buttons: A "Delete 2", B "Cancel"');
    expect(prompt).toContain('Reply: "no don’t"');
    expect(opts).toMatchObject({ maxTokens: 2 });
  });

  it('the card’s own Cancel, said or typed, is Cancel without a pass, whatever the model says', async () => {
    // Phone, 5 Dec (1.0.5): "Cancel." and "Cancel" gave yes and deleted two to-dos.
    for (const said of ['Cancel.', 'Cancel', ' cancel! ', 'CANCEL'])
      expect(await cardFor(said, 'A')).toEqual({
        kind: 'do',
        tool: 'card',
        args: { do: 'no' },
      });
    expect(mockAsk).not.toHaveBeenCalled();
  });

  it('A yes, B no; anything but one clear letter never confirms, and the card stays', async () => {
    expect(await cardFor('go on', 'A')).toMatchObject({ args: { do: 'yes' } });
    expect(await cardFor('nah', ' B.')).toMatchObject({ args: { do: 'no' } });
    // Unclear: sorted as if no card waited (the card tool is never the sorter's pick).
    for (const unclear of ['A or B', 'AB', 'Answer: A', '', 'Yes'])
      expect(await cardFor('hmm', unclear, 'card')).not.toMatchObject({ tool: 'card' });
  });
});

test('a pick that cannot act now is asked again with it named, not answered plainly', async () => {
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'file_action' }).mockResolvedValueOnce({ text: 'message' });
  const r = await decideRequest('Send that to Chloe', { photo: false });
  expect(r.decision).toMatchObject({ kind: 'do', tool: 'message' });
  expect(mockAsk).toHaveBeenCalledTimes(2);
  expect(mockAsk.mock.calls[1][0]).toContain('Not possible now: file_action');
});

test('a word that is no choice is asked again, naming it; a tool then picked stands', async () => {
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'cancel' }).mockResolvedValueOnce({ text: 'timer' });
  const d = (await decideRequest('Cancel the timer', {})).decision;
  expect(d).toEqual({ kind: 'do', tool: 'timer' });
  expect(mockAsk.mock.calls[1][0]).toMatch(/^"cancel" is not a choice/);
  // The offered words are not asked again.
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'answer' });
  expect((await decideRequest('Hello', {})).decision).toEqual({ kind: 'answer' });
  expect(mockAsk).toHaveBeenCalledTimes(1);
});

test('a request that overflows the room left beside the kept prompt is sorted again, not answered', async () => {
  mockAsk.mockClear();
  mockAsk
    .mockResolvedValueOnce({ text: 'A' })
    .mockRejectedValueOnce(
      new Error(
        'Status Code: 9. Message: Prefill input length exceeds available state entries (remaining capacity: 371).',
      ),
    )
    .mockResolvedValueOnce({ text: 'todo_list' });
  const r = await decideRequest('delete my to-do to water the test plants', {
    previous: { q: 'my to-dos', a: 'One to-do.' },
    recent: 'a to-do: Water the test plants',
  });
  expect(r.decision).toMatchObject({ kind: 'do', tool: 'todo_list' });
  expect(mockAsk.mock.calls[1][0] as string).toMatch(/a to-do: Water the test plants/);
  expect(mockAsk.mock.calls[2][0] as string).not.toMatch(/a to-do: Water the test plants/);
});

// Phone, 14 Dec: "Hey Sidekick, what does the sign say?" with the camera on: "Not enough space left
// in the context window ... 3722 + 391 >= 4096". The prompt is budgeted before the call, and a
// runtime that still says it is full (any wording) is asked again one level leaner.
test('with the camera on, the prompt that goes to the sorter fits the room left beside the kept prompt', async () => {
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: 'look' });
  await decideRequest('what does the sign say', {
    previous: { q: 'what is on the shelf '.repeat(12), a: 'a long earlier answer '.repeat(20) },
    recent: 'Recent things: 1. a note, 2 minutes ago: '.padEnd(500, 'x'),
    device: { cameraOn: true, view: 'v'.repeat(300), captions: 'c'.repeat(300) } as never,
  });
  const call = mockAsk.mock.calls.find((c) => (c[3] as { pass?: string }).pass === 'sorter')!;
  const system = (call[3] as { system: string }).system;
  const prompt = call[0] as string;
  expect(tokensOf(prompt.length)).toBeLessThanOrEqual(sortBudgetTokens(system.length));
  expect(prompt).toContain('what does the sign say');
  expect(prompt).toMatch(/camera/);
});

test.each([
  'Status Code: 9. Message: Not enough space left in the context window for the input: 3722 + 391 >= 4096',
  'Input token ids are too long. Exceeding the maximum number of tokens allowed: 4096',
  'Max number of tokens reached, the context window is full.',
  'Required tokens (4300) exceeds max_num_tokens (4096)',
  'Task failed with state: 7',
])('a full window said as "%s" is sorted again, leaner', async (said) => {
  mockAsk.mockClear();
  mockAsk.mockRejectedValueOnce(new Error(said)).mockResolvedValueOnce({ text: 'look' });
  const r = await decideRequest('what does the sign say', { device: { cameraOn: true } as never });
  expect(r.decision).toEqual({ kind: 'do', tool: 'look' });
  const sorts = mockAsk.mock.calls.filter((c) => (c[3] as { pass?: string }).pass === 'sorter');
  expect(sorts).toHaveLength(2);
});

test('another failure of the sorter still fails (the caller answers plainly and logs it)', async () => {
  mockAsk.mockClear();
  mockAsk.mockRejectedValueOnce(new Error('Model not loaded'));
  await expect(decideRequest('delete my to-do', {})).rejects.toThrow('Model not loaded');
});

describe('a pick runs only when the message asks the phone for it (ASKED_SYSTEM)', () => {
  const picks = (word: string) => {
    mockAsk.mockClear();
    mockChecked.mockClear();
    mockAsk.mockResolvedValueOnce({ text: word });
  };
  const says = (letter: string) => mockChecked.mockResolvedValueOnce({ text: letter });
  const advice = 'I never finish what I start, how can I get better at it?';

  test('advice sorted to a tool is an answer when the model says it was not asked for', async () => {
    picks('reminder');
    says('B');
    const r = await decideRequest(advice);
    expect(r.decision).toEqual({ kind: 'answer' });
    expect(r.reply).toContain('not asked');
    // The check read the message and the pick, with its own system prompt.
    const [prompt, , , opts] = mockChecked.mock.calls[0] as [
      string,
      unknown,
      unknown,
      { system: string },
    ];
    expect(prompt).toContain(advice);
    expect(prompt).toContain('reminder:');
    expect(opts.system).toBe(ASKED_SYSTEM);
  });

  test('a request for the tool keeps it', async () => {
    picks('timer');
    says('A');
    expect((await decideRequest('Start a four minute timer')).decision).toEqual({
      kind: 'do',
      tool: 'timer',
    });
  });

  test('a lookup pick is checked the same way, news is not', async () => {
    picks('lookup');
    says('B');
    expect((await decideRequest(advice)).decision).toEqual({ kind: 'answer' });
    picks('news');
    await decideRequest('What is in the headlines?');
    expect(mockChecked).not.toHaveBeenCalled();
  });

  test('a reply that is not one letter keeps the pick, and so does a failure of the check', async () => {
    picks('navigate');
    mockChecked.mockResolvedValueOnce({ text: 'maybe' });
    expect((await decideRequest(advice)).decision).toEqual({ kind: 'do', tool: 'navigate' });
    picks('navigate');
    mockChecked.mockRejectedValueOnce(new Error('model is busy'));
    expect((await decideRequest(advice)).decision).toEqual({ kind: 'do', tool: 'navigate' });
  });

  test('not asked for an answer already, nor with a photo, a file or a card', async () => {
    picks('answer');
    await decideRequest(advice);
    expect(mockChecked).not.toHaveBeenCalled();
    for (const opts of [{ photo: true }, { file: true }] as Opts[]) {
      picks('reminder');
      await decideRequest(advice, opts);
    }
    expect(mockChecked).not.toHaveBeenCalled();
  });

  test('every tool the sorter can pick has a line for the check', () => {
    for (const t of DECIDE_TOOLS) expect(pickedLine({ kind: 'do', tool: t.name })).toMatch(t.name);
    expect(pickedLine({ kind: 'answer' })).toBeNull();
    expect(parseAsked('A')).toBe(true);
    expect(parseAsked(' b.')).toBeNull();
    expect(parseAsked('B')).toBe(false);
    expect(parseAsked('Another')).toBeNull();
  });
});
