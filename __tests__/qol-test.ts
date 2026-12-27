/**
 * Quality-of-life work (claude/qol-actions): one-off online access, quiet actions, the speaker
 * toggle, and chat basics. Logic is tested directly; screen wiring is tied to the source.
 */
import { DRAFT_KEEP_MS } from '@/features/ask/waiting-kept';
import { draftFromKept } from '@/features/ask/send-queue';
import { Conversation } from '@/engine/conversation';
import { exchangeOf, exchangesShown, type ChatMessage } from '@/features/ask/chat-logic';
import { Notices } from '@/engine/notices';
import {
  beginOnlineOnce,
  clearOnlineOnce,
  endOnlineOnce,
  grantOnlineOnce,
  onlineAllowed,
} from '@/engine/online-access';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));

declare const __dirname: string;
const fs = jest.requireActual<{ readFileSync: (p: string, enc: string) => string }>('fs');
const source = (file: string) => fs.readFileSync(`${__dirname}/../${file}`, 'utf8');

beforeEach(() => clearOnlineOnce());

describe('online once (qol-online-once)', () => {
  it('a grant opens only for the request it was given for, once', () => {
    grantOnlineOnce('weather in leeds');
    expect(onlineAllowed()).toBe(false);
    beginOnlineOnce('weather in leeds');
    expect(onlineAllowed()).toBe(true);
    expect(endOnlineOnce()).toBe(true);
    expect(onlineAllowed()).toBe(false);
    expect(endOnlineOnce()).toBe(false);
  });

  it('a request that never went online ends without the "once" line', () => {
    grantOnlineOnce('a');
    beginOnlineOnce('a');
    expect(endOnlineOnce()).toBe(false);
  });

  it('no online-capable tool reads the setting itself: they all use onlineAllowed()', () => {
    for (const f of [
      'src/web/lookup.ts',
      'src/web/research.ts',
      'src/web/currency.ts',
      'src/engine/shared-doc.ts',
    ]) {
      const src = source(f);
      expect({ f, direct: /getSettings\(\)\.webLookup/.test(src) }).toEqual({ f, direct: false });
      expect({ f, uses: src.includes('onlineAllowed') }).toEqual({ f, uses: true });
    }
    // location.ts: the weather uses it; the one direct read is the street name of a place.
    const loc = source('src/engine/location.ts');
    expect(loc).toMatch(/if \(!onlineAllowed\(\)\)\s+return \{\s+text: WEATHER_NEEDS_ONLINE/);
    expect(loc.match(/getSettings\(\)\.webLookup/g)).toHaveLength(1);
  });

  it('the lookup, research and weather refusals offer the same card', () => {
    const a = source('src/engine/assistant.ts');
    expect(a).toContain("offerBlockedSetting('online_lookup'");
    expect(a).toContain('offerBlockedSetting(loc.needs');
    expect(a).toContain('RESEARCH_OFF_CARD');
  });
});

describe('quiet actions (qol-quiet-actions)', () => {
  it('a reply marked quiet gets no bubble and no model words, but its faint line stays', () => {
    const a = source('src/engine/assistant.ts');
    expect(a).toMatch(/if \(o\.quiet\)[\s\S]{0,300}quiet: true/);
    expect(source('src/features/ask/AskScreen.tsx')).toMatch(
      /else if \(r\.quiet\) \{[\s\S]{0,650}info: true[\s\S]{0,120}filter\(\(x\) => x\.id !== replyId\)/,
    );
  });

  it('the faint line comes once the status line has gone, and never after an Undo', () => {
    jest.useFakeTimers();
    const list = new Notices();
    list.post({ key: 'w', kind: 'info', text: 'x' });
    expect(list.fading()).toBeUndefined();
    list.post({ key: 'k', kind: 'info', text: 'x', fadeMs: 500 });
    expect(list.fading()).toBe('k');
    jest.advanceTimersByTime(501);
    expect(list.fading()).toBeUndefined();
    jest.useRealTimers();
    expect(source('src/features/ask/MessageBubble.tsx')).toContain('n.key === m.after');
    expect(source('src/features/ask/AskScreen.tsx')).toContain('`${x.after}:done`');
  });

  it('an info line with fadeMs and an Undo action stays until its time is up', () => {
    jest.useFakeTimers();
    const list = new Notices();
    const undo = jest.fn();
    list.post(
      {
        key: 'k',
        kind: 'info',
        text: 'Online lookup: off',
        fadeMs: 500,
        actions: [{ label: 'Undo', id: 'undo' }],
      },
      undo,
    );
    list.act('k', 'undo');
    expect(undo).toHaveBeenCalled();
    list.post({ key: 'j', kind: 'info', text: 'x', fadeMs: 500 });
    jest.advanceTimersByTime(501);
    expect(list.all).toHaveLength(0);
    jest.useRealTimers();
  });
});

describe('speaker toggle and mute (qol-voice-toggle-mute)', () => {
  const header = source('src/features/ask/ChatHeader.tsx');
  const screen = source('src/features/ask/AskScreen.tsx');
  it('the header has a switch for Speak answers, stop-and-mute while speaking', () => {
    expect(header).toContain("t('Stop speaking and mute answers')");
    expect(header).toContain("t('Spoken answers on. Tap to mute.')");
    expect(header).toContain('role="switch"');
  });
  it('it is wired to the Speak answers setting and stops the voice', () => {
    expect(screen).toMatch(
      /const toggleSpeaker = \(\) => \{[\s\S]*mute\(\);[\s\S]*speakAnswers: false/,
    );
    expect(screen).toContain('onSpeaker={toggleSpeaker}');
  });
  it('tapping the speaking answer stops it, and Stop while answering exists', () => {
    expect(source('src/features/ask/MessageBubble.tsx')).toContain(
      'onPress={!user && speaking && onMute ? onMute : undefined}',
    );
    expect(source('src/features/ask/Composer.tsx')).toContain("accessibilityLabel={t('Stop')}");
  });
});

describe('chat basics (qol-basics)', () => {
  it('long-press selects the words (the system menu copies and shares); delete stays', () => {
    const b = source('src/features/ask/MessageBubble.tsx');
    expect(b).toContain('selectable');
    expect(b).not.toContain("text: 'Edit'");
    expect(source('src/features/ask/AskScreen.tsx')).toContain("action === 'delete'");
  });
  it('the draft is kept a moment after the last key and expires', () => {
    expect(DRAFT_KEEP_MS).toBeLessThan(2000);
    expect(source('src/features/ask/AskScreen.tsx')).toMatch(
      /keepDraft\([\s\S]{0,80}DRAFT_KEEP_MS/,
    );
    const now = Date.now();
    expect(draftFromKept(JSON.stringify({ text: 'half a thought', at: now }), now + 1000)).toBe(
      'half a thought',
    );
    expect(draftFromKept(JSON.stringify({ text: 'old', at: now }), now + 30 * 86_400_000)).toBe('');
  });
});

describe('delete any message (qol-basics)', () => {
  const turn = (n: number) => ({ q: `q${n}`, a: `a${n}`, at: n * 1000 });

  it('a held turn leaves the model’s chat, which starts fresh from what is left', () => {
    const c = new Conversation({ summary: 'S', turns: [turn(1), turn(2), turn(3)] }, 2500);
    expect(c.forget('q2', 'a2')).toBe('turn');
    expect(c.state.turns.map((t) => t.q)).toEqual(['q1', 'q3']);
    expect(c.state.summary).toBe('S');
  });

  it('an older exchange may be in the summary: it is cleared, then written again', () => {
    const c = new Conversation({ summary: 'we talked about Oslo', turns: [turn(5)] }, 2500);
    expect(c.forget('q1', 'a1')).toBe('summary');
    expect(c.state.summary).toBe('');
    expect(c.state.turns).toHaveLength(1);
    c.rebuilt('we talked about Rome');
    expect(c.state.summary).toBe('we talked about Rome');
    c.rebuilt(null);
    expect(c.state.summary).toBe('we talked about Rome');
  });

  it('nothing to forget with no summary', () => {
    expect(new Conversation({ summary: '', turns: [] }, 2500).forget('x', 'y')).toBe('none');
  });

  const msg = (id: string, role: 'user' | 'assistant', text: string, at: number) =>
    ({ id, role, text, at }) as ChatMessage;
  const all = [
    msg('u1', 'user', 'q1', 1),
    msg('a1', 'assistant', 'a1', 2),
    msg('u2', 'user', 'q2', 3),
    msg('a2', 'assistant', 'a2', 4),
  ];
  it('either half finds its exchange', () => {
    expect(exchangeOf(all, 'u1').map((m) => m.id)).toEqual(['u1', 'a1']);
    expect(exchangeOf(all, 'a2').map((m) => m.id)).toEqual(['u2', 'a2']);
    expect(exchangeOf(all, 'nope')).toEqual([]);
    expect(exchangesShown(all)).toEqual([
      { q: 'q1', a: 'a1', at: 2 },
      { q: 'q2', a: 'a2', at: 4 },
    ]);
  });
});
