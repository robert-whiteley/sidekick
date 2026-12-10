import {
  turnOutcome,
  VOICE_CHAT_IDLE_MS,
  voiceChatIdle,
  voiceChatState,
} from '@/features/ask/voice-chat-logic';

describe('"I didn\'t catch that"', () => {
  it('is not shown when the words were recognised (final or live)', () => {
    expect(
      turnOutcome({ finalText: 'what time is it', partialText: '', voiceChat: false }),
    ).toEqual({ ask: 'what time is it', notice: null });
    // The final text came back empty but the live words were seen: asked, no notice.
    expect(turnOutcome({ finalText: '', partialText: 'what time', voiceChat: true })).toEqual({
      ask: 'what time',
      notice: null,
    });
    expect(
      turnOutcome({ finalText: ' ', partialText: 'hello', voiceChat: false }).notice,
    ).toBeNull();
  });
  it('is shown only for a real empty recognition outside voice chat', () => {
    expect(turnOutcome({ finalText: '', partialText: '', voiceChat: false })).toEqual({
      ask: null,
      notice: 'miss',
    });
    expect(turnOutcome({ finalText: '', partialText: '', voiceChat: true })).toEqual({
      ask: null,
      notice: null,
    });
  });
});

describe('voice chat status', () => {
  it('is one state: listening unless answering or speaking', () => {
    expect(voiceChatState({ busy: false, speaking: false })).toBe('listening');
    expect(voiceChatState({ busy: true, speaking: false })).toBe('thinking');
    expect(voiceChatState({ busy: true, speaking: true })).toBe('speaking');
  });
  it('a forgotten chat ends after a quiet spell', () => {
    expect(voiceChatIdle(0, VOICE_CHAT_IDLE_MS - 1)).toBe(false);
    expect(voiceChatIdle(0, VOICE_CHAT_IDLE_MS)).toBe(true);
  });
});
