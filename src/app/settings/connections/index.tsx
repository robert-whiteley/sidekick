import { useState } from 'react';
import { View } from 'react-native';

import { readDeviceProfile } from '@/engine/device-profile';
import { onIphone } from '@/engine/platform-text';
import { notificationAccessGranted, openNotificationAccess } from '@/memory/sources';
import type { ReadIncomingMode } from '@/engine/hands-free-logic';
import { healthOffered } from '@/integrations/health';
import { installedNoteApps } from '@/integrations/note-apps';
import { noteAppLabel } from '@/integrations/note-apps-logic';
import { INTEGRATIONS } from '@/integrations/registry';
import { Page } from '@/features/settings/Page';
import { st } from '@/features/settings/registry-text';
import { SourcesSection } from '@/features/settings/SourcesSection';
import { useSettings } from '@/features/settings/useSettings';
import { ChoiceRow, NavRow, Row, Section, styles } from '@/features/settings/ui';
import { integrationAvailability } from '@/features/settings/connections-logic';
import { AccessRow } from '@/features/settings/AccessRow';
import { grantLabel } from '@/engine/approval-logic';
import { AppText, TextButton } from '@/ui';
import { t } from '@/i18n';
import { googleAvailable } from '@/integrations/google';

export default function ConnectionsSettings() {
  const [profile] = useState(() => readDeviceProfile());
  const { s: settings, set } = useSettings();
  // The notes apps installed now; a chosen one that was since removed stays listed by name.
  const [apps] = useState(() => installedNoteApps());
  const noteOptions = [
    { value: 'sidekick', label: 'Sidekick' },
    ...apps.map((a) => ({ value: a.pkg, label: a.label })),
    ...(settings.notesIn !== 'sidekick' && !apps.some((a) => a.pkg === settings.notesIn)
      ? [{ value: settings.notesIn, label: noteAppLabel(settings.notesIn, apps) }]
      : []),
  ];
  return (
    <Page title="Connections">
      <Section title="Sending">
        <Row
          {...st('ask_before_apps')}
          value={settings.askBeforeApps}
          onChange={(v) => set({ askBeforeApps: v })}
        />
        <ChoiceRow
          {...st('sending')}
          options={[
            { value: 'countdown', label: 'After 5 s' },
            { value: 'instant', label: 'At once' },
            { value: 'ask', label: 'Ask me first' },
          ]}
          value={settings.actionSend === 'countdown' ? null : settings.actionSend}
          recommended="countdown"
          onChange={(v) => set({ actionSend: v ?? 'countdown' })}
        />
        {/* iPhone apps can't read other apps' messages (ADR 0006). */}
        {onIphone() ? null : (
          <ChoiceRow<ReadIncomingMode>
            {...st('read_messages_aloud')}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'headphones', label: 'With headphones or in the car' },
              { value: 'always', label: 'Always' },
            ]}
            value={settings.readIncoming}
            recommended="off"
            onChange={(v) => set({ readIncoming: v })}
          />
        )}
        {/* Android: the incoming-call notification, through notification access (CallAnnounce.kt). */}
        {onIphone() ? null : (
          <Row
            {...st('say_who_is_calling')}
            value={settings.sayCaller}
            onChange={(v) => {
              // Told to the phone side by caller-name.ts, which follows the setting.
              set({ sayCaller: v });
              if (v && !notificationAccessGranted()) openNotificationAccess();
            }}
          />
        )}
      </Section>
      {settings.alwaysAllowReads.length ? (
        <Section title="Always allowed">
          <AppText variant="bodySmall" tone="muted">
            {t('Read without a card each time. Remove one to be asked again.')}
          </AppText>
          {settings.alwaysAllowReads.map((tool) => (
            <View key={tool} style={styles.itemRow}>
              <AppText style={styles.flex} numberOfLines={1}>
                {grantLabel(tool)}
              </AppText>
              <TextButton
                title="Remove"
                onPress={() =>
                  set({ alwaysAllowReads: settings.alwaysAllowReads.filter((x) => x !== tool) })
                }
                accessibilityLabel={t('Ask again before reading {source}', {
                  source: grantLabel(tool),
                })}
              />
            </View>
          ))}
        </Section>
      ) : null}
      <Section title="Apps Sidekick can use">
        {/* Health hides itself on Android while the build has no Health Connect permissions. */}
        {INTEGRATIONS.filter((i) => i.id !== 'health' || healthOffered()).map((i) => {
          const a = integrationAvailability(i, profile, googleAvailable());
          return (
            <NavRow
              key={i.id}
              label={i.name}
              hint={
                !a.available
                  ? a.why
                  : a.only
                    ? t('On iPhone: {list}', {
                        list: i.switches
                          .filter((s) => a.only!.includes(s.id))
                          .map((s) =>
                            t(s.label)
                              .replace(/ \(.*\)$/, '')
                              .toLowerCase(),
                          )
                          .join(', '),
                      })
                    : profile.platform === 'ios'
                      ? (i.descriptionIphone ?? i.description)
                      : i.description
              }
              href={{ pathname: '/settings/connections/[id]', params: { id: i.id } }}
            />
          );
        })}
      </Section>
      {/* The iPhone's own Reminders app can hold the reminders made here (apple-reminders.ts). */}
      {onIphone() ? (
        <Section title="Reminders">
          <ChoiceRow<'sidekick' | 'apple'>
            {...st('reminders_list')}
            options={[
              { value: 'sidekick', label: 'Sidekick’s list' },
              { value: 'apple', label: 'Apple Reminders' },
            ]}
            value={settings.remindersIn}
            recommended="sidekick"
            onChange={(v) => set({ remindersIn: v ?? 'sidekick' })}
          />
          {settings.remindersIn === 'apple' ? <AccessRow id="reminders" /> : null}
        </Section>
      ) : null}
      {/* Notes stay in Sidekick unless a notes app on the phone is chosen (notes-tool.ts). */}
      {onIphone() ? null : (
        <Section title="Notes">
          <ChoiceRow<string>
            {...st('notes_app')}
            options={noteOptions}
            value={settings.notesIn}
            recommended="sidekick"
            onChange={(v) => set({ notesIn: v ?? 'sidekick' })}
          />
        </Section>
      )}
      <Section title="Smart home">
        <NavRow {...st('smart_home')} href="/settings/connections/smart-home" />
      </Section>
      {onIphone() ? null : (
        <Section title="Mail">
          <NavRow {...st('mail')} href="/settings/connections/mail" />
        </Section>
      )}
      <SourcesSection onChanged={() => {}} />
    </Page>
  );
}
