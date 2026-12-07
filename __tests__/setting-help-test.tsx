/**
 * Asking about a setting while looking at it: press and hold a row (or its accessibility action)
 * for a sheet with the registry's words; "Ask about this" puts the question into the main chat
 * (no side chat), shown by the docked Ask Sidekick bar. And the copy rule: one short sentence on
 * the page, the rest behind the sheet or More.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AskBar } from '@/features/ask/AskBar';
import { aboutMessage, chatBridge, ChatBridge, chatTail } from '@/features/ask/chat-bridge';
import type { ChatMessage } from '@/features/ask/chat-logic';
import { parseFillReply, validateCall } from '@/engine/tools-logic';
import { NavRow, Row } from '@/features/settings/ui';
import { SettingHelpHint, SettingHelpHost } from '@/features/settings/SettingHelp';
import { helpEntry, registrySetting } from '@/features/settings/setting-help';
import { firstSentence, hasMore } from '@/ui/text-logic';

const mockKv = new Map<string, string | null>();
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), dismissTo: jest.fn() },
  Stack: { Screen: () => null },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string | null) => void mockKv.set(k, v),
  },
}));

const sent: string[] = [];
beforeEach(() => {
  mockKv.clear();
  sent.length = 0;
  chatBridge.askAbout(null);
  chatBridge.publish(chatTail([]));
  chatBridge.setSender((t) => void sent.push(t));
});
afterAll(() => chatBridge.setSender(null));

const user = (text: string): ChatMessage => ({ id: `u${text}`, role: 'user', text, at: 1 });
const reply = (text: string, pending = false): ChatMessage => ({
  id: `a${text}`,
  role: 'assistant',
  text,
  at: 1,
  pending,
});

describe('one short sentence on the page', () => {
  it('takes the first sentence; numbers and "e.g." do not end it', () => {
    expect(firstSentence('Keep photos you ask about. Later questions can look again.')).toBe(
      'Keep photos you ask about.',
    );
    expect(firstSentence('Needs a 0.5 GB download on Wi-Fi. Then it works.')).toBe(
      'Needs a 0.5 GB download on Wi-Fi.',
    );
    const eg = 'Speech is kept after they agree, e.g. you ask first. Not legal advice.';
    expect(firstSentence(eg)).toBe('Speech is kept after they agree, e.g. you ask first.');
    expect(firstSentence('No full stop')).toBe('No full stop');
    expect(hasMore('One. Two.')).toBe(true);
    expect(hasMore('One.')).toBe(false);
  });
});

describe('what the sheet says', () => {
  it('uses the registry’s line for a setting, with its detail behind More, found by id or name', () => {
    expect(registrySetting('Speak answers')?.id).toBe('speak_answers');
    expect(registrySetting('Get quick fixes (Recommended)')?.id).toBeDefined();
    const e = helpEntry({ title: 'Speak answers', text: 'Words from the screen.' });
    expect(e).toMatchObject({ id: 'speak_answers', desc: 'Say answers out loud.' });
    expect(e.detail).toMatch(/read aloud/);
    // A row whose title is not the registry's name (a switch on an app's page) is found by id.
    const sw = helpEntry({ title: 'Read my calendar', id: 'calendar_read' });
    expect(sw.id).toBe('calendar_read');
    expect(sw.detail).toMatch(/Connections → Calendar/);
  });

  it('falls back to the row’s own text', () => {
    const e = helpEntry({ title: 'Something else', text: 'What it says about itself.' });
    expect(e).toMatchObject({ desc: 'What it says about itself.', detail: '' });
  });
});

describe('the one main chat, from another page', () => {
  it('a message about a setting names it; with nothing typed it asks what it does', () => {
    expect(aboutMessage('Online lookup', ' is it safe? ')).toBe(
      'About “Online lookup”: is it safe?',
    );
    expect(aboutMessage('Online lookup', '')).toBe('About “Online lookup”: What does this do?');
    expect(aboutMessage(null, ' hello ')).toBe('hello');
    // The help tool's one argument takes the id: a question about that setting. The shapes the
    // model wrote for these messages (cloud bench) all mean the same.
    const asked = { ok: true, args: { about: 'settings', setting: 'online_lookup' } };
    expect(validateCall({ tool: 'help', args: { about: 'online_lookup' } })).toEqual(asked);
    expect(validateCall({ tool: 'help', args: { setting: 'online_lookup' } })).toEqual(asked);
    expect(
      validateCall({ tool: 'help', args: { about: 'settings', setting: 'online_lookup' } }),
    ).toEqual(asked);
    expect(validateCall(parseFillReply('{"help": "online_lookup"}', 'help')!)).toEqual(asked);
    expect(validateCall(parseFillReply('{"help": "settings"}', 'help')!)).toEqual({
      ok: true,
      args: { about: 'settings' },
    });
    expect(validateCall({ tool: 'help', args: { about: 'features', setting: 'voice' } })).toEqual({
      ok: true,
      args: { about: 'features' },
    });
    expect(
      validateCall(parseFillReply('{"online_lookup": "What does this do?"}', 'help')!),
    ).toEqual(asked);
    expect(validateCall({ tool: 'help', args: { about: 'Online lookup' } })).toEqual(asked);
    // Its own word for a feature: not settings and not a setting.
    expect(validateCall({ tool: 'help', args: { about: 'camera' } })).toEqual({
      ok: true,
      args: { about: 'features' },
    });
    expect(validateCall({ tool: 'help', args: {} }).ok).toBe(false);
    // A registry setting: its id is in the message, word for word the help tool's argument.
    expect(aboutMessage({ name: 'Online lookup', id: 'online_lookup' }, '')).toBe(
      'About the “Online lookup” setting (online_lookup): What does this do?',
    );
  });

  it('the end of the chat: the last question with its answer so far', () => {
    const msgs = [user('one'), reply('first'), user('two'), reply('', true)];
    expect(chatTail(msgs, 'Thinking…', 1)).toMatchObject({
      question: { text: 'two' },
      reply: { pending: true },
      progress: 'Thinking…',
      queued: 1,
    });
    expect(chatTail([user('one')])).toMatchObject({ question: { text: 'one' }, reply: null });
    expect(chatTail([])).toMatchObject({ question: null, reply: null });
  });

  it('sends through the chat screen’s own path', () => {
    const b = new ChatBridge();
    const got: string[] = [];
    b.setSender((t) => void got.push(t));
    b.askAbout('Speak answers', 'speak_answers');
    expect(b.send('')).toBe(true);
    expect(b.send('and now?')).toBe(true);
    expect(got).toEqual([
      'About the “Speak answers” setting (speak_answers): What does this do?',
      'and now?',
    ]);
    expect(b.send('  ')).toBe(false);
  });

  it('says the registry setting with the message, and a row’s own words where it was asked (phone, vc16)', () => {
    const b = new ChatBridge();
    const got: { text: string; extra?: object }[] = [];
    b.setSender((text, extra) => void got.push({ text, extra }));
    // A typed question keeps the setting: its id goes with it, for the answer.
    b.askAbout('Keep video for', 'keep_video', 'Storage', 'How long video is kept.');
    b.send('is it safe?');
    expect(got[0].extra).toEqual({
      label: 'About “Keep video for”: is it safe?',
      where:
        'The user asked this in Settings › Storage, where the “Keep video for” setting is on screen.',
      setting: 'keep_video',
    });
    // A row that is not a registry setting: what its sheet says goes with it (no guessing).
    b.askAbout('Storage', undefined, 'Settings', 'What uses space and how long things are kept.');
    b.send('');
    expect(got[1].extra).toEqual({
      label: 'About “Storage”: What does this do?',
      where:
        'The user asked this in Settings, where “Storage” is on screen. What the app says about ' +
        '“Storage”: What uses space and how long things are kept.',
    });
  });

  it('sent while the chat screen is not mounted (a page opened by a link): delivered when it mounts', async () => {
    const b = new ChatBridge();
    expect(b.available).toBe(false);
    b.askAbout('Storage');
    expect(b.send('how much is free?')).toBe(true);
    expect(b.send('and video?')).toBe(true);
    expect(b.undelivered).toBe(2);
    const got: string[] = [];
    b.setSender((t) => void got.push(t));
    // After the screen's own effects have run, in the order sent.
    expect(got).toEqual([]);
    await Promise.resolve();
    expect(got).toEqual(['About “Storage”: how much is free?', 'and video?']);
    expect(b.undelivered).toBe(0);
    // A chat that went away again before delivery keeps them for the next one.
    const c = new ChatBridge();
    c.send('later');
    c.setSender(() => {});
    c.setSender(null);
    await Promise.resolve();
    expect(c.undelivered).toBe(1);
  });
});

describe('in Settings', () => {
  const page = (
    <SettingHelpHost>
      <SettingHelpHint />
      <Row
        label="Speak answers"
        hint="Say answers out loud. More words that only the row has."
        value
        onChange={() => {}}
      />
      <AskBar />
    </SettingHelpHost>
  );

  it('the row shows one sentence; press and hold shows its description, with More', async () => {
    await render(page);
    expect(screen.getAllByText('Say answers out loud.')).toHaveLength(1);
    expect(screen.queryByText(/only the row has/)).toBeNull();
    expect(screen.getByText('Press and hold any setting to ask about it.')).toBeTruthy();
    await fireEvent(screen.getAllByRole('switch')[0], 'longPress');
    expect(screen.getAllByText('Say answers out loud.')).toHaveLength(2);
    expect(screen.queryByText(/A question asked by voice is still answered aloud/)).toBeNull();
    // More: the registry's detail (how it works, what it costs).
    await fireEvent.press(screen.getByText('More'));
    expect(screen.getByText(/A question asked by voice is still answered aloud/)).toBeTruthy();
    // Used once: the tip is not shown the next time Settings opens.
    await screen.unmount();
    await render(page);
    expect(screen.queryByText('Press and hold any setting to ask about it.')).toBeNull();
  });

  it('"Ask about this" goes into the main chat, and its answer shows in the bar on this page', async () => {
    await render(page);
    await fireEvent(screen.getAllByRole('switch')[0], 'longPress');
    await fireEvent.press(screen.getByText('Ask about this'));
    expect(screen.getByText('About “Speak answers”')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Ask Sidekick'), 'does it work in the car?');
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(sent).toEqual([
      'About the “Speak answers” setting (speak_answers): does it work in the car?',
    ]);
    // The chat screen answers; the bar shows the same exchange.
    await act(async () =>
      chatBridge.publish(
        chatTail([user(sent[0]), reply('Yes, it reads answers aloud there too.')]),
      ),
    );
    // The answer is a compact line (it must not cover the page); a tap opens the exchange.
    expect(screen.getByText('Yes, it reads answers aloud there too.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Show the whole answer'));
    expect(
      screen.getByText(
        'About the “Speak answers” setting (speak_answers): does it work in the car?',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Yes, it reads answers aloud there too.')).toBeTruthy();
    expect(screen.getByText('Open chat')).toBeTruthy();
    // The next message is an ordinary one in the same chat.
    await fireEvent.changeText(screen.getByLabelText('Ask Sidekick'), 'thanks');
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(sent[1]).toBe('thanks');
  });

  it('screen readers get the same help as an action on the row', async () => {
    await render(page);
    const row = screen.getAllByRole('switch')[0];
    expect(row.props.accessibilityActions).toEqual([{ name: 'help', label: 'What does this do?' }]);
    await act(async () => row.props.onAccessibilityAction({ nativeEvent: { actionName: 'help' } }));
    expect(screen.getByText('Ask about this')).toBeTruthy();
  });

  it('the tip can be closed and stays closed', async () => {
    await render(page);
    await fireEvent.press(screen.getByLabelText('Close this tip'));
    expect(screen.queryByText('Press and hold any setting to ask about it.')).toBeNull();
    await screen.unmount();
    await render(page);
    expect(screen.queryByText('Press and hold any setting to ask about it.')).toBeNull();
  });

  it('with the chat screen not mounted, the bar is there: the message waits and the chat is opened', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { dismissTo: jest.Mock } };
    router.dismissTo.mockClear();
    chatBridge.setSender(null);
    await render(page);
    await fireEvent.changeText(screen.getByLabelText('Ask Sidekick'), 'what is using space?');
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(sent).toEqual([]);
    expect(chatBridge.undelivered).toBe(1);
    expect(router.dismissTo).toHaveBeenCalledWith('/');
    // The chat screen mounts and takes it.
    await act(async () => chatBridge.setSender((t) => void sent.push(t)));
    expect(sent).toEqual(['what is using space?']);
  });

  // Phone, vc13: the bar opened with "What does this do?" looking typed in, Enter made a new line,
  // the bubble showed the setting's id, the answer said to open Settings, and a long press on a
  // page's row (Storage) just opened it.
  const onPage = (
    <SettingHelpHost page="Camera & audio">
      <Row label="Speak answers" hint="Say answers out loud." value onChange={() => {}} />
      <NavRow label="Storage" hint="What uses space on the phone." href="/storage" />
      <AskBar />
    </SettingHelpHost>
  );
  const extras: unknown[] = [];

  it('opens empty with a hint and the usual question as a chip; Enter sends', async () => {
    chatBridge.setSender((t, x) => void (sent.push(t), extras.push(x)));
    extras.length = 0;
    await render(onPage);
    await fireEvent(screen.getAllByRole('switch')[0], 'longPress');
    await fireEvent.press(screen.getByText('Ask about this'));
    const field = screen.getByLabelText('Ask Sidekick');
    expect(field.props.value).toBe('');
    expect(field.props.placeholder).toBe('Ask about “Speak answers”');
    expect(screen.queryByLabelText('Send')).toBeNull();
    await fireEvent.press(screen.getByText('What does this do?'));
    expect(sent).toEqual(['About the “Speak answers” setting (speak_answers): What does this do?']);
    expect(extras[0]).toEqual({
      label: 'About “Speak answers”: What does this do?',
      where:
        'The user asked this in Settings › Camera & audio, where the “Speak answers” setting is on screen.',
      setting: 'speak_answers',
    });
    await fireEvent.changeText(screen.getByLabelText('Ask Sidekick'), 'and in the car?');
    await fireEvent(screen.getByLabelText('Ask Sidekick'), 'submitEditing');
    expect(sent[1]).toBe('and in the car?');
  });

  it('a row that opens a page has the same help on a long press', async () => {
    await render(onPage);
    await fireEvent(screen.getByText('Storage'), 'longPress');
    expect(screen.getByText('Ask about this')).toBeTruthy();
    expect(screen.getAllByText('What uses space on the phone.')).toHaveLength(2);
    // Asked about, the row's own words go with the question (the answer had to guess: vc16).
    chatBridge.setSender((t, x) => void (sent.push(t), extras.push(x)));
    extras.length = 0;
    await fireEvent.press(screen.getByText('Ask about this'));
    await fireEvent.press(screen.getByText('What does this do?'));
    expect(extras[0]).toMatchObject({
      where: expect.stringMatching(
        /What the app says about “Storage”: What uses space on the phone/,
      ),
    });
  });
});
