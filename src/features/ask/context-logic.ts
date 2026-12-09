/**
 * The header's Context button: Sidekick's hearing (Listen: wake word and what is said around
 * you, remembered) and seeing (the live camera) in one place. Pure text and rules; the services
 * behind it are unchanged (listen.ts, live-camera.ts). Tested in __tests__/context-logic-test.ts.
 */
import { t } from '@/i18n';

export type Senses = { hearing: boolean; seeing: boolean };

/** What a screen reader says for the button; the iPhone has no hearing (ADR 0006). */
export function contextLabel(s: Senses, hearingAvailable = true): string {
  if (!hearingAvailable) return s.seeing ? t('Context: seeing on') : t('Context: seeing off');
  if (s.hearing && s.seeing) return t('Context: hearing on, seeing on');
  if (s.hearing) return t('Context: hearing on, seeing off');
  if (s.seeing) return t('Context: hearing off, seeing on');
  return t('Context: hearing off, seeing off');
}

/**
 * Long press: anything on is switched off (and remembered); with everything off, the last used
 * combination comes back (hearing alone the first time; seeing alone on the iPhone).
 */
export function quickContext(
  now: Senses,
  last: Senses | null,
  hearingAvailable = true,
): { next: Senses; remember: Senses | null } {
  if (now.hearing || now.seeing) return { next: { hearing: false, seeing: false }, remember: now };
  const back = last && (last.hearing || last.seeing) ? last : { hearing: true, seeing: false };
  const next = hearingAvailable ? back : { hearing: false, seeing: true };
  return { next, remember: null };
}

const KEY = 'context.last.v1';
type Kv = { kvGet(key: string): string | null; kvSet(key: string, value: string | null): void };

export function readLastContext(kv: Kv): Senses | null {
  try {
    const v = kv.kvGet(KEY);
    return v ? { hearing: v.includes('h'), seeing: v.includes('s') } : null;
  } catch {
    return null;
  }
}

export function saveLastContext(kv: Kv, s: Senses): void {
  try {
    kv.kvSet(KEY, `${s.hearing ? 'h' : ''}${s.seeing ? 's' : ''}`);
  } catch {
    // Nothing to keep it in (tests): the next long press uses the default.
  }
}
