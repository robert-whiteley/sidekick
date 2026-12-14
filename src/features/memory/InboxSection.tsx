import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import SidekickNative from '../../../modules/sidekick-native';
import { askNotificationPermission } from '@/engine/followup-notify';
import { errorLabel } from '@/engine/log';
import { pickAttachment } from '@/engine/shared-doc';
import { savedReply } from '@/engine/capture-tool';
import { getSettings } from '@/engine/settings';
import { formatTime, Section, styles } from '@/features/settings/ui';
import { integrationsNative } from '@/integrations/native';
import { isOn } from '@/integrations/prefs';
import {
  deleteCapture,
  type CaptureItem,
  listCaptures,
  onCapturesChange,
  saveCapture,
} from '@/memory/capture';
import { SOURCE_LABEL } from '@/memory/capture-logic';
import { type Followup, formatDueShown, kindShown } from '@/memory/followup-logic';
import {
  dismissFollowup,
  listFollowups,
  onFollowupsChange,
  updateFollowup,
} from '@/memory/followups';
import { AppText, ListRow, TextButton, TextField } from '@/ui';
import { currentLanguage, t } from '@/i18n';

/**
 * "Remember this": what was shared, copied, picked as a screenshot or said, kept so it can be
 * asked about in the chat like any memory. Dates found in it wait here as suggested reminders
 * until approved. Nothing is read from the clipboard or the gallery until a button here is tapped.
 */
export function InboxSection() {
  const [items, setItems] = useState<CaptureItem[]>([]);
  const [follow, setFollow] = useState<Followup[]>([]);
  const [draft, setDraft] = useState('');
  const [msg, setMsg] = useState('');
  const [off, setOff] = useState(getSettings().offTheRecord);

  const reload = useCallback(async () => {
    try {
      setItems(await listCaptures(100));
      setFollow((await listFollowups()).filter((f) => f.status === 'suggested'));
      setOff(getSettings().offTheRecord);
    } catch (e) {
      console.log(`[capture] list failed: ${errorLabel(e)}`);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  useEffect(() => {
    const a = onCapturesChange(() => void reload());
    const b = onFollowupsChange(() => void reload());
    return () => {
      a();
      b();
    };
  }, [reload]);

  const keep = async (run: () => ReturnType<typeof saveCapture>) => {
    try {
      const r = await run();
      setMsg(savedReply(r).text);
      return r.ok;
    } catch (e) {
      setMsg(t('Couldn’t keep that.'));
      console.log(`[capture] save failed: ${errorLabel(e)}`);
      return false;
    }
  };

  const write = async () => {
    if (await keep(() => saveCapture({ source: 'typed', text: draft }))) setDraft('');
  };

  const paste = async () => {
    if (!isOn('phoneInfo', 'clipboard')) {
      setMsg(t('Reading the clipboard is off. Turn it on in Settings, Connections.'));
      return;
    }
    const text = integrationsNative()?.clipboardText?.();
    if (!text?.trim()) {
      setMsg(t('There is nothing copied.'));
      return;
    }
    await keep(() => saveCapture({ source: 'clipboard', text }));
  };

  const screenshot = async () => {
    try {
      const f = await pickAttachment();
      if (!f) return;
      const path = f.filePath;
      if (!path || !/^image\//.test(f.mime ?? '')) {
        setMsg(t('Pick a picture or a screenshot.'));
        if (path) SidekickNative.deleteFile(path);
        return;
      }
      await keep(() => saveCapture({ source: 'screenshot', imagePath: path }));
      SidekickNative.deleteFile(path);
    } catch (e) {
      console.log(`[capture] pick failed: ${errorLabel(e)}`);
      setMsg(t('Couldn’t open the picker.'));
    }
  };

  const approve = async (f: Followup) => {
    if (f.kind === 'reminder' && f.dueAt == null) {
      router.push('/memory?tab=todos');
      return;
    }
    await updateFollowup(f.id, { status: 'approved' });
    if (f.kind === 'reminder' && !(await askNotificationPermission()))
      setMsg(t('Notifications are off for Sidekick, so this reminder will not alert you.'));
  };

  return (
    <Section title="Remember this">
      <AppText variant="bodySmall" tone="muted">
        {t(
          'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.',
        )}
      </AppText>
      {off ? (
        <AppText variant="bodySmall" tone="muted">
          {t('You are off the record, so nothing can be kept right now.')}
        </AppText>
      ) : null}
      <View style={styles.actions}>
        <TextButton title="Paste what I copied" onPress={() => void paste()} />
        <TextButton title="Choose a screenshot" onPress={() => void screenshot()} />
      </View>
      <View style={styles.actions}>
        <TextButton
          title="Say it"
          onPress={() =>
            router.push({ pathname: '/', params: { entry: 'listen', t: `${Date.now()}` } })
          }
        />
      </View>
      <View style={styles.itemRow}>
        <TextField
          containerStyle={styles.flex}
          value={draft}
          onChangeText={setDraft}
          placeholder="Write something to keep"
          accessibilityLabel={t('Something to keep')}
          multiline
        />
        <TextButton title="Keep" onPress={() => void write()} />
      </View>
      {msg ? (
        <AppText variant="bodySmall" tone="muted" accessibilityLiveRegion="polite">
          {msg}
        </AppText>
      ) : null}
      {items.length === 0 && (
        <AppText variant="bodySmall" tone="muted">
          {t('Nothing kept yet. Share something to Sidekick from any app, or use a button above.')}
        </AppText>
      )}
      {items.map((c) => {
        const mine = follow.filter((f) => f.sourceMomentId === c.id);
        return (
          <View key={c.id} style={styles.item}>
            <ListRow
              title={c.title}
              supporting={`${formatTime(c.at)} · ${SOURCE_LABEL[c.source]}${c.body ? ` · ${c.body}` : ''}`}
              trailing={
                c.photoPath ? (
                  <Image
                    source={{ uri: `file://${c.photoPath}` }}
                    style={{ width: 40, height: 40, borderRadius: 6 }}
                    accessibilityIgnoresInvertColors
                  />
                ) : undefined
              }
            />
            {mine.map((f) => {
              const due = formatDueShown(f, new Date());
              return (
                <View key={f.id} style={styles.itemRow}>
                  <AppText style={styles.rowText} variant="bodySmall">
                    {`${t('Suggested {kind}', { kind: currentLanguage() === 'en' ? kindShown(f.kind).toLowerCase() : kindShown(f.kind) })}: ${f.title}${due ? ` · ${due}` : ''}`}
                  </AppText>
                  <TextButton title="Approve" onPress={() => void approve(f)} />
                  <TextButton title="Dismiss" onPress={() => void dismissFollowup(f.id)} danger />
                </View>
              );
            })}
            <View style={styles.actions}>
              <TextButton title="Delete" onPress={() => void deleteCapture(c.id)} danger />
            </View>
          </View>
        );
      })}
    </Section>
  );
}
