import SidekickNative from '../../modules/sidekick-native';
import type { ChatState, Turn } from '@/engine/conversation';
import { errorLabel } from '@/engine/log';

/** The continuous chat's running summary and recent turns, kept across app restarts. */
export const CHAT_STATE_KEY = 'chat.state.v1';

const isTurn = (t: unknown): t is Turn =>
  !!t &&
  typeof (t as Turn).q === 'string' &&
  typeof (t as Turn).a === 'string' &&
  typeof (t as Turn).at === 'number';

export function parseChatState(raw: string | null): ChatState {
  try {
    const v = JSON.parse(raw ?? '') as Partial<ChatState>;
    return {
      summary: typeof v.summary === 'string' ? v.summary : '',
      ...(typeof v.earlier === 'string' && v.earlier ? { earlier: v.earlier } : {}),
      ...(typeof v.absorbed === 'number' && v.absorbed > 0 ? { absorbed: v.absorbed } : {}),
      turns: Array.isArray(v.turns) ? v.turns.filter(isTurn) : [],
    };
  } catch {
    return { summary: '', turns: [] };
  }
}

export function loadChatState(): ChatState {
  try {
    return parseChatState(SidekickNative.kvGet(CHAT_STATE_KEY));
  } catch {
    return { summary: '', turns: [] };
  }
}

export function saveChatState(s: ChatState) {
  try {
    SidekickNative.kvSet(CHAT_STATE_KEY, JSON.stringify(s));
  } catch (e) {
    console.log(`[chat] state not saved: ${errorLabel(e)}`);
  }
}

/** Delete all data: the summary and turns go too. */
export function clearChatState() {
  try {
    SidekickNative.kvSet(CHAT_STATE_KEY, null);
  } catch {
    // nothing saved
  }
}

/** When the chat on screen began (New chat): older exchanges stay in memory, not on screen. */
export const CHAT_START_KEY = 'chat.start.v1';

export function loadChatStart(): number {
  try {
    const n = Number(SidekickNative.kvGet(CHAT_START_KEY) ?? 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveChatStart(at: number) {
  try {
    SidekickNative.kvSet(CHAT_START_KEY, String(at));
  } catch (e) {
    console.log(`[chat] start not saved: ${errorLabel(e)}`);
  }
}
