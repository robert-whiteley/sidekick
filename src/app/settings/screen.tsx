import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, View } from 'react-native';

import {
  addExclusion,
  DEFAULT_EXCLUDED,
  removeExclusion,
  type ServiceStatus,
} from '@/engine/screen-service-logic';
import {
  openAndroidAccessibility,
  pauseScreenReading,
  screenServiceView,
  withdrawConsent,
} from '@/engine/screen-service';
import { ScreenDisclosure } from '@/features/screen/ScreenDisclosure';
import { Page } from '@/features/settings/Page';
import { useSettings } from '@/features/settings/useSettings';
import { Button, ChoiceRow, Row, Section, styles } from '@/features/settings/ui';
import { countScreenMemories, deleteScreenMemories } from '@/memory/screen-memory';
import { RETENTION_CHOICES_DAYS } from '@/memory/screen-memory-logic';
import { AppText, showDialog, TextButton, TextField } from '@/ui';
import { t } from '@/i18n';

/** Built when drawn, so it is in the language in use. */
const statusText = (): Record<ServiceStatus, string> => ({
  unavailable: t('Not available in this version of Sidekick.'),
  off: t('Off. Nothing is read.'),
  waiting: t('Waiting for you to turn it on in Android’s Accessibility settings.'),
  paused: t('Paused. Nothing is read until you resume.'),
  on: t('On. Sidekick reads the text on your screen only when you ask.'),
  blocked: t(
    'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.',
  ),
});

/**
 * Settings, Phone, Read the screen text. The page explains the benefit; the prominent disclosure
 * is its own screen (ScreenDisclosure) and the only way to the first yes. A second switch,
 * Screen memory, has its own disclosure. Pause, excluded apps and delete are here too, and the
 * notification the phone shows while it is on has a Pause button (ScreenIndicator.kt).
 */
export default function ScreenTextScreen() {
  const { s, set } = useSettings();
  const [view, setView] = useState(screenServiceView());
  const [count, setCount] = useState(0);
  const [asking, setAsking] = useState<'screen' | 'memory' | null>(null);
  const [adding, setAdding] = useState('');

  const refresh = useCallback(() => {
    setView(screenServiceView());
    void countScreenMemories()
      .then(setCount)
      .catch(() => {});
  }, []);

  // Back from Android's settings, or from a disclosure.
  useFocusEffect(
    useCallback(() => {
      refresh();
      const sub = AppState.addEventListener('change', (st) => st === 'active' && refresh());
      return () => sub.remove();
    }, [refresh]),
  );

  const consented = view.status !== 'off' && view.status !== 'unavailable';
  const turnOff = () => {
    withdrawConsent('screen');
    // An app cannot switch itself off in Android: its own switch is where that is done.
    if (view.status === 'on' || view.status === 'paused' || view.status === 'waiting')
      openAndroidAccessibility();
    refresh();
  };
  const toggleMemory = (on: boolean) => {
    if (on) return setAsking('memory');
    withdrawConsent('memory');
    refresh();
  };
  const addApp = () => {
    const next = addExclusion(s.screenExcluded, adding);
    if (next.length === s.screenExcluded.length)
      return void showDialog(
        'Not a package name',
        'Type an app’s package name, like com.example.bank. End with * to match every app that starts with it.',
      );
    set({ screenExcluded: next });
    setAdding('');
  };

  return (
    <Page title="Read the screen text">
      <Section title="Read the screen text">
        <AppText>
          {t(
            'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.',
          )}
        </AppText>
        <AppText variant="bodySmall" tone="muted">
          {statusText()[view.status]}
        </AppText>
        {view.status === 'off' ? (
          <Button title="Turn on" onPress={() => setAsking('screen')} />
        ) : null}
        {view.status === 'waiting' || view.status === 'blocked' ? (
          <>
            <Button
              title="Open Android’s Accessibility settings"
              onPress={openAndroidAccessibility}
            />
            <AppText variant="bodySmall" tone="muted">
              {t(
                'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.',
              )}
            </AppText>
          </>
        ) : null}
        {view.status === 'on' || view.status === 'paused' ? (
          <View style={styles.itemRow}>
            {view.status === 'paused' ? (
              <TextButton
                title="Resume"
                onPress={() => {
                  pauseScreenReading(0);
                  setTimeout(refresh, 300);
                }}
              />
            ) : (
              <>
                <TextButton
                  title="Pause 15 minutes"
                  onPress={() => {
                    pauseScreenReading(15);
                    setTimeout(refresh, 300);
                  }}
                />
                <TextButton
                  title="Pause 1 hour"
                  onPress={() => {
                    pauseScreenReading(60);
                    setTimeout(refresh, 300);
                  }}
                />
              </>
            )}
          </View>
        ) : null}
        {consented ? <Button title="Turn off" onPress={turnOff} danger /> : null}
        <AppText variant="bodySmall" tone="muted">
          {t(
            'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.',
          )}
        </AppText>
      </Section>

      {consented ? (
        <Section title="Apps that are never read">
          <AppText variant="bodySmall" tone="muted">
            {t(
              'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.',
            )}
          </AppText>
          {s.screenExcluded.map((e) => (
            <View key={e} style={styles.itemRow}>
              <AppText style={styles.flex} numberOfLines={1}>
                {e}
              </AppText>
              <TextButton
                title="Remove"
                onPress={() => set({ screenExcluded: removeExclusion(s.screenExcluded, e) })}
                accessibilityLabel={t('Stop excluding {app}', { app: e })}
              />
            </View>
          ))}
          <TextField
            label="Add an app (package name)"
            value={adding}
            onChangeText={setAdding}
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={addApp}
          />
          <Button title="Add" onPress={addApp} disabled={!adding.trim()} />
          <Button
            title="Start again from the suggested list"
            onPress={() => set({ screenExcluded: [...DEFAULT_EXCLUDED] })}
          />
        </Section>
      ) : null}

      {consented ? (
        <Section title="Screen memory">
          <AppText variant="bodySmall" tone="muted">
            {t(
              'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.',
            )}
          </AppText>
          <Row label="Remember what I see on screen" value={view.memory} onChange={toggleMemory} />
          {view.memory ? (
            <>
              <ChoiceRow
                label="Keep screen memories for"
                options={RETENTION_CHOICES_DAYS.map((d) => ({
                  value: d,
                  label: d === 1 ? t('1 day') : t('{n} days', { n: d }),
                }))}
                value={
                  RETENTION_CHOICES_DAYS.includes(s.screenRetentionDays as 1)
                    ? s.screenRetentionDays
                    : 7
                }
                recommended={7}
                onChange={(v) => set({ screenRetentionDays: v ?? 7 })}
              />
              <Row
                label="Include in backups and Export everything"
                hint="Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else."
                value={s.screenInBackup}
                onChange={(v) => set({ screenInBackup: v })}
              />
            </>
          ) : null}
          <AppText variant="bodySmall" tone="muted">
            {count === 1 ? t('1 screen kept.') : t('{n} screens kept.', { n: count })}
          </AppText>
          {count > 0 ? (
            <Button
              danger
              title="Delete all screen memories"
              onPress={() =>
                showDialog(
                  t('Delete all screen memories?'),
                  count === 1
                    ? t('1 kept screen will be deleted from this phone. This can’t be undone.')
                    : t('{n} kept screens will be deleted from this phone. This can’t be undone.', {
                        n: count,
                      }),
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () => void deleteScreenMemories().then(refresh),
                    },
                  ],
                )
              }
            />
          ) : null}
        </Section>
      ) : null}

      <ScreenDisclosure
        kind={asking ?? 'screen'}
        visible={asking !== null}
        onClose={() => {
          setAsking(null);
          refresh();
        }}
      />
    </Page>
  );
}
