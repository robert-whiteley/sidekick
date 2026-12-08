/** Reads the texts and notifications a question may be answered from (phone-rows-logic.ts). */
import { integrationsNative, messageThreads } from '@/integrations/native';
import { isOn } from '@/integrations/prefs';
import { ensureTelephony, readTexts, telephonyStatus } from '@/integrations/sms';

import { notificationRows, phoneRowsData, TEXT_DAYS, textRows } from './phone-rows-logic';

/**
 * The rows for "find in my texts / notifications": both are read when allowed, since a text or a
 * notification may hold the answer. Null when nothing can be read at all (the caller says why).
 */
export async function phoneRows(now = Date.now()): Promise<string | null> {
  const n = integrationsNative();
  if (!n) return null;
  let texts: string[] = [];
  let notes: string[] = [];
  let read = false;
  if (isOn('messages', 'sms') && n.readSms && (await ensureTelephony('readSms', false)) === 'ok') {
    const items = await readTexts(
      {
        type: 'texts',
        name: null,
        last: false,
        unread: false,
        range: { from: now - TEXT_DAYS * 86_400_000, to: now, label: '' },
      },
      now,
    ).catch(() => null);
    if (items) {
      read = true;
      texts = textRows(items);
    }
  }
  if (isOn('notifications', 'read') && n.notificationAccess()) {
    read = true;
    notes = notificationRows(messageThreads(false));
  }
  console.log(
    `[phone-rows] texts=${texts.length} notifications=${notes.length} sms=${isOn('messages', 'sms')} status=${JSON.stringify(telephonyStatus())}`,
  );
  return read ? phoneRowsData(texts, notes) : null;
}
