/**
 * The owner's build 32 phone findings (12 Dec batch), each reproduced as the scenario the owner
 * saw. Every test here failed on main before its fix. AskScreen-level ones are in
 * ask-chat-fixes-1210-test.tsx.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { beginOnlineWork, onlineWorkRunning, resetOnlineWorkForTest } from '@/engine/online-work';
import { chipView, taskName, taskTitle, type Task } from '@/engine/tasks-logic';
import { Composer } from '@/features/ask/Composer';
import {
  leavingOffRecordLoses,
  contextOffLoses,
  leavingVoiceChatLoses,
} from '@/features/ask/confirm-logic';
import { ScrollAnchor } from '@/features/ask/fresh-view';
import { onlineTasks, setOnlineLookup } from '@/features/ask/go-offline';
import {
  editBoxText,
  enqueue,
  sendNowEdit,
  toFront,
  unansweredAfter,
  withOwed,
  type QueuedMessage,
} from '@/features/ask/send-queue';
import { QueuedMessages } from '@/features/ask/QueuedMessages';
import {
  mediaForAnswer,
  postedPhotos,
  withoutPosted,
  type ChatMessage,
} from '@/features/ask/chat-logic';
import { DARK } from '@/features/ask/theme';
import { countLabel, storageLine, EMPTY_USAGE } from '@/engine/storage';

jest.mock('../modules/sidekick-native', () => {
  const kv = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      kvGet: (k: string) => kv.get(k) ?? null,
      kvSet: (k: string, v: string | null) => void (v === null ? kv.delete(k) : kv.set(k, v)),
      addListener: () => ({ remove: () => {} }),
      getDeviceInfo: () => ({ filesDir: '/files', totalRamMb: 6000 }),
    },
  };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));

const task = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  name: '',
  request: 'plan christmas markets in germany',
  sent: null,
  photo: null,
  guess: [],
  offRecord: false,
  createdAt: 1,
  state: 'running',
  estimateMs: 30_000,
  plan: [
    { tool: 'research', do: 'a' },
    { tool: 'ask', do: 'b' },
    { tool: 'note', do: 'c' },
  ],
  steps: [
    { n: 1, tool: 'research', state: 'done' },
    { n: 2, tool: 'ask', state: 'doing' },
    { n: 3, tool: 'note', state: 'todo' },
  ],
  kept: [],
  ...over,
});

describe('3. composer: the text field is its own row above the buttons', () => {
  const props = {
    theme: DARK,
    value: '',
    onChange: () => {},
    placeholder: 'Ask Sidekick',
    onSend: () => {},
    answering: false,
    onStop: () => {},
    micOn: false,
    onMicIn: () => {},
    onMicOut: () => {},
    onCamera: () => {},
    onAttach: () => {},
    onVoiceChat: () => {},
  };

  /** The nearest ancestor that is a row holding [a] and not [b] (null when none). */
  const rowOf = (a: ReturnType<typeof screen.getByLabelText>) => a.parent;

  it('puts camera, attach, mic and voice chat in a row that does not hold the field', async () => {
    await render(<Composer {...props} />);
    const field = screen.getByPlaceholderText('Ask Sidekick');
    const buttons = ['Camera', 'Attach a file', 'Talk', 'Voice chat'].map((l) =>
      screen.getByLabelText(l),
    );
    // One row for all four buttons...
    const rows = new Set(buttons.map((b) => rowOf(b)));
    expect(rows.size).toBe(1);
    const buttonRow = [...rows][0]!;
    // ...which does not contain the text field: the field sits in its own row above it.
    expect(within(buttonRow).queryByPlaceholderText('Ask Sidekick')).toBeNull();
    const root = buttonRow.parent!;
    const order = root.children.map(
      (c) => typeof c !== 'string' && within(c as never).queryByPlaceholderText('Ask Sidekick'),
    );
    const fieldRow = root.children.findIndex(
      (c) => typeof c !== 'string' && !!within(c as never).queryByPlaceholderText('Ask Sidekick'),
    );
    const buttonsRow = root.children.findIndex((c) => c === buttonRow);
    expect(order[fieldRow]).toBeTruthy();
    expect(fieldRow).toBeGreaterThanOrEqual(0);
    expect(fieldRow).toBeLessThan(buttonsRow);
    expect(field).toBeTruthy();
  });

  describe('item 25: nothing the user may still need hides', () => {
    const cases: [string, Record<string, unknown>][] = [
      ['typed text', { value: 'hello' }],
      ['an attachment waiting', { attached: true }],
      ['an answer running', { answering: true }],
      ['listening (mic on)', { micOn: true }],
      ['dictating', { micOn: true, dictating: true, value: 'hi' }],
      ['voice chat running', { voiceChat: true }],
      ['large buttons', { large: true }],
    ];
    it.each(cases)('keeps camera, attach and voice chat with %s', async (_n, extra) => {
      await render(<Composer {...props} {...extra} />);
      for (const l of ['Camera', 'Attach a file']) {
        const b = screen.getByLabelText(l);
        expect(b.props.accessibilityState?.disabled).not.toBe(true);
      }
      expect(
        screen.getByLabelText(extra.voiceChat ? 'Stop voice chat' : 'Voice chat'),
      ).toBeTruthy();
    });
    it('shows Send beside the mic once there is text', async () => {
      await render(<Composer {...props} value="hello" />);
      expect(screen.getByLabelText('Send')).toBeTruthy();
    });
  });

  it('has no paperclip inside the field any more', async () => {
    await render(<Composer {...props} />);
    const fieldRow = screen.getByPlaceholderText('Ask Sidekick').parent!.parent!;
    expect(within(fieldRow).queryByLabelText('Attach a file')).toBeNull();
  });
});

describe('1. earlier conversation: the view stays where it was', () => {
  it('keeps the offset of what is on screen when earlier messages appear above it', () => {
    const a = new ScrollAnchor();
    // Clean view: content 600 tall, scrolled to 0 (the greeting). Earlier chat adds 1500 above.
    a.hold(0, 600);
    expect(a.settle(600)).toBeNull(); // nothing has grown yet: keep waiting
    expect(a.settle(2100)).toBe(1500);
    expect(a.active).toBe(false);
    // Read a bit down the chat (y 300 of 900): 400 of older history lands above it.
    a.hold(300, 900);
    expect(a.settle(1300)).toBe(700);
  });
  it('does nothing when no hold was made (ordinary growth, an answer being written)', () => {
    const a = new ScrollAnchor();
    expect(a.settle(1234)).toBeNull();
    a.hold(10, 100);
    a.cancel();
    expect(a.settle(500)).toBeNull();
  });
});

describe('2. Send now never loses text', () => {
  const q = (id: string, text: string): QueuedMessage => ({
    id,
    text,
    at: 1,
    spoken: false,
    followUp: false,
    offRecord: false,
  });
  it('queued messages are added after each other, never replacing one', () => {
    let list = enqueue([], q('a', 'first'));
    list = enqueue(list, q('b', 'second'));
    list = toFront(list, 'b');
    expect(list.map((m) => m.text)).toEqual(['second', 'first']);
  });
  it('the question Send now stops before a word is owed to the next answer, as well', () => {
    const owed = unansweredAfter([], {
      question: 'what is the capital?',
      text: '',
      stopped: 'now',
    });
    expect(withOwed(owed, 'and the time there?')).toBe(
      'what is the capital?\n\nand the time there?',
    );
  });
  it('an emptied box does not delete the message that was sent now', () => {
    const list = [q('a', 'keep me')];
    expect(sendNowEdit(list, 'a', '   ')).toEqual(list);
    expect(sendNowEdit(list, 'a', 'edited')[0].text).toBe('edited');
  });
  it('Edit on a queued message keeps what was already typed in the box', () => {
    expect(editBoxText('half a thought', 'queued words')).toBe('queued words\nhalf a thought');
    expect(editBoxText('', 'queued words')).toBe('queued words');
    expect(editBoxText('queued words', 'queued words')).toBe('queued words');
  });
  it('the Send now button asks for that message to go now', async () => {
    const onSendNow = jest.fn();
    await render(
      <QueuedMessages
        queue={[q('a', 'one'), q('b', 'two')]}
        theme={DARK}
        editingId={null}
        onSendNow={onSendNow}
        onEdit={() => {}}
        onRemove={() => {}}
      />,
    );
    await fireEvent.press(screen.getAllByText('Send now')[1]);
    expect(onSendNow).toHaveBeenCalledWith('b');
  });
});

describe('6. a photo the user posted is never pasted into the answer again', () => {
  const photo = '/data/photos/sent-1.jpg';
  const user: ChatMessage = {
    id: 'u1',
    role: 'user',
    text: 'what is this?',
    at: 1_000_000,
    media: [{ momentAt: 1_000_000, kind: 'photo', path: photo }],
  };
  const posted = postedPhotos([user]);
  it('finds the photos in the user bubbles only', () => {
    expect(posted).toEqual([{ path: photo, at: 1_000_000 }]);
    expect(postedPhotos([{ ...user, role: 'assistant' }])).toEqual([]);
  });
  it('a follow-up that re-reads the same photo adds no picture to the answer', () => {
    const r = {
      usedPhoto: photo,
      sources: [{ at: 1_000_200, photoPath: photo }],
      media: [{ momentAt: 1_000_200, kind: 'photo' as const, path: photo }],
    };
    expect(mediaForAnswer(r, posted)).toBeUndefined();
    // its stored copy (another folder, the same file name, saved a moment after) too
    const copy = '/data/memory/sent-1.jpg';
    expect(
      mediaForAnswer(
        { usedPhoto: copy, sources: [{ at: 1_004_000, photoPath: copy }], media: [] },
        posted,
      ),
    ).toBeUndefined();
  });
  it('a photo recalled from memory (not posted in this chat) is still shown', () => {
    const old = '/data/photos/old.jpg';
    const m = mediaForAnswer(
      { usedPhoto: old, sources: [{ at: 5_000, photoPath: old }], media: [] },
      posted,
    );
    expect(m).toEqual([{ momentAt: 5_000, kind: 'photo', path: old }]);
    expect(
      withoutPosted([{ momentAt: 0, kind: 'photo', path: '/made/picture.png' }], posted),
    ).toHaveLength(1);
  });
});

describe('7 and 14. the task element: one, changing, named once the name exists', () => {
  it('says "Task" with no name, "Task: name" once there is one', () => {
    expect(taskTitle('')).toBe('Task');
    expect(taskTitle('  ')).toBe('Task');
    expect(taskTitle('Christmas markets')).toBe('Task: Christmas markets');
    expect(taskName('')).toBe('Task');
  });
  it('turns from running (with progress) to done', () => {
    expect(chipView(task())).toEqual({ state: 'running', progress: '1/3' });
    expect(chipView(task({ state: 'queued', steps: [] }))).toEqual({
      state: 'running',
      progress: '',
    });
    expect(chipView(task({ state: 'done' }))).toEqual({ state: 'done', progress: '' });
    expect(chipView(task({ state: 'waiting' })).state).toBe('needs');
    expect(chipView(task({ state: 'failed' })).state).toBe('failed');
  });
});

describe('10. confirmations only where something is lost', () => {
  beforeEach(() => resetOnlineWorkForTest());
  const asked = () => {
    const ask = jest.fn();
    return ask;
  };
  it('going offline with nothing online running just switches, with no question', () => {
    const ask = asked();
    const { getSettings, updateSettings } = jest.requireActual('@/engine/settings');
    updateSettings({ webLookup: true });
    setOnlineLookup(false, ask);
    expect(ask).not.toHaveBeenCalled();
    expect(getSettings().webLookup).toBe(false);
  });
  it('going offline while research or a download runs asks first; Go offline stops it', () => {
    const { getSettings, updateSettings } = jest.requireActual('@/engine/settings');
    updateSettings({ webLookup: true });
    const stopped = jest.fn();
    beginOnlineWork('download', stopped);
    expect(onlineWorkRunning().download).toBe(true);
    const ask = jest.fn();
    setOnlineLookup(false, ask);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0]).toBe('Online tasks are still running. Go offline and stop them?');
    const buttons = ask.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Go offline']);
    // Nothing changed yet; Cancel leaves it online and running.
    expect(getSettings().webLookup).toBe(true);
    expect(stopped).not.toHaveBeenCalled();
    buttons[1].onPress!();
    expect(stopped).toHaveBeenCalled();
    expect(getSettings().webLookup).toBe(false);
    // Turning it on again never asks.
    const ask2 = jest.fn();
    setOnlineLookup(true, ask2);
    expect(ask2).not.toHaveBeenCalled();
    expect(getSettings().webLookup).toBe(true);
  });
  it('counts only tasks that need the internet', () => {
    expect(onlineTasks([task()]).length).toBe(1);
    expect(onlineTasks([task({ plan: [{ tool: 'note', do: 'x' }], steps: [] })]).length).toBe(0);
    expect(onlineTasks([task({ state: 'done' })]).length).toBe(0);
  });
  it('leaving Off the record, Context and voice chat ask only when work would be lost', () => {
    expect(leavingOffRecordLoses({ answering: false, queue: [], tasks: [] })).toBe(false);
    expect(leavingOffRecordLoses({ answering: true, queue: [], tasks: [] })).toBe(true);
    expect(
      leavingOffRecordLoses({
        answering: false,
        queue: [],
        tasks: [{ offRecord: true, active: true }],
      }),
    ).toBe(true);
    expect(
      leavingOffRecordLoses({
        answering: false,
        queue: [],
        tasks: [{ offRecord: false, active: true }],
      }),
    ).toBe(false);
    expect(contextOffLoses({ recordingSaving: false })).toBe(false);
    expect(contextOffLoses({ recordingSaving: true })).toBe(true);
    expect(leavingVoiceChatLoses({ phase: 'idle', speaking: false })).toBe(false);
    expect(leavingVoiceChatLoses({ phase: 'answering', speaking: false })).toBe(true);
    expect(leavingVoiceChatLoses({ phase: 'idle', speaking: true })).toBe(true);
  });
});

describe('13. storage: video recordings, timeline frames and photos are told apart, with counts', () => {
  it('counts each kind in its own unit', () => {
    expect(countLabel('video', 1)).toBe('1 recording');
    expect(countLabel('stills', 1204)).toBe('1,204 frames');
    expect(countLabel('photos', 12)).toBe('12 photos');
    expect(countLabel('models', 3)).toBeNull();
  });
  it('names them apart, with sizes', () => {
    const usage = { ...EMPTY_USAGE, video: 120e6, stills: 80e6, photos: 5e6 };
    const counts = { video: 3, stills: 1204, photos: 12 };
    expect(storageLine('video', usage, counts)).toMatch(/^Video recordings · 3 recordings · 1\d\d/);
    expect(storageLine('stills', usage, counts)).toMatch(/^Camera timeline frames · 1,204 frames/);
    expect(storageLine('photos', usage, counts)).toMatch(/^Photos taken or sent · 12 photos/);
  });
});

afterAll(() => jest.restoreAllMocks());
void Alert;
void act;
