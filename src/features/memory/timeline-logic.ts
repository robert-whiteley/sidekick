import { dateLocale, t } from '@/i18n';
import type { Moment } from '@/memory/store';
/** Groups items (newest first) into days with a plain heading: Today, Yesterday, "Mon 3 Nov". */
export function groupByDay<T extends { at: number }>(
  items: T[],
  now = new Date(),
): { day: string; items: T[] }[] {
  const out: { day: string; items: T[] }[] = [];
  let key = NaN;
  for (const it of items) {
    const k = startOfDay(it.at);
    if (k !== key) {
      key = k;
      out.push({ day: dayHeading(k, now), items: [] });
    }
    out[out.length - 1].items.push(it);
  }
  return out;
}

/** Midnight (local) of the day [t] falls in. */
export function startOfDay(t: number | Date): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** A day as a heading: Today, Yesterday, or the phone's short form ("Mon 3 Nov"). */
export function dayLabel(at: number, now = new Date()): string {
  const k = startOfDay(at);
  const days = Math.round((startOfDay(now) - k) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(k).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(new Date(k).getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

/** The same heading in the app's language (Today, Yesterday, the date in its format): for the screen. */
export function dayHeading(at: number, now = new Date()): string {
  const k = startOfDay(at);
  const days = Math.round((startOfDay(now) - k) / 86_400_000);
  if (days === 0) return t('Today');
  if (days === 1) return t('Yesterday');
  return new Date(k).toLocaleDateString(dateLocale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(new Date(k).getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

/** Who or what a memory came from, as the Memory lists show it. */
export function who(m: Moment): string {
  if (m.kind === 'photo') return t('Photo');
  if (m.kind === 'frame') return t('Camera');
  if (m.kind === 'answer') return t('Asked Sidekick');
  if (m.kind === 'picture') return t('Picture Sidekick drew');
  if (m.kind === 'note') return t('Your note');
  if (m.kind === 'conversation_note') return t('Conversation notes');
  if (m.kind === 'file') return t('File');
  if (m.kind === 'event') return t('Calendar');
  if (m.kind === 'notification') return t('Notification');
  if (m.kind === 'screen') return t('Screen');
  if (m.kind === 'capture') return t('Remember this');
  if (m.kind === 'question' || m.isOwner) return t('You');
  return m.speakerName ?? (m.speakerId ? t('Voice {id}', { id: m.speakerId }) : t('Someone'));
}
