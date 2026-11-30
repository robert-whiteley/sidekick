import { useState } from 'react';

import { readDeviceProfile } from '@/engine/device-profile';
import { onIphone, platformText } from '@/engine/platform-text';
import type { ReadIncomingMode } from '@/engine/hands-free-logic';
import { INTEGRATIONS } from '@/integrations/registry';
import { Page } from '@/features/settings/Page';
import { SourcesSection } from '@/features/settings/SourcesSection';
import { useSettings } from '@/features/settings/useSettings';
import { ChoiceRow, NavRow, Section } from '@/features/settings/ui';
import { integrationAvailability } from '@/features/settings/connections-logic';
import { AccessRow } from '@/features/settings/AccessRow';

export default function ConnectionsSettings() {
  const [profile] = useState(() => readDeviceProfile());
  const { s: settings, set } = useSettings();
  return (
    <Page title="Connections">
      <Section title="Sending">
        <ChoiceRow
          label={platformText('sendingLabel')}
          hint={platformText('sendingHint')}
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
            label="Read new messages aloud"
            hint={
              'Reads new messages as they arrive; say "reply …" to answer. Needs Notification access.'
            }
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
      </Section>
      <Section title="Apps Sidekick can use">
        {INTEGRATIONS.map((i) => {
          const a = integrationAvailability(i, profile);
          return (
            <NavRow
              key={i.id}
              label={i.name}
              hint={
                !a.available
                  ? a.why
                  : a.only
                    ? `On iPhone: ${i.switches
                        .filter((s) => a.only!.includes(s.id))
                        .map((s) => s.label.replace(/ \(.*\)$/, '').toLowerCase())
                        .join(', ')}`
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
            label="Where reminders go"
            hint="New reminders and to-dos are kept in Sidekick’s own list or in the iPhone’s Reminders app, where they also show on the lock screen and the watch."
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
      <Section title="Smart home">
        <NavRow
          label="Smart home"
          hint={
            settings.smartHome
              ? 'On: your own Home Assistant box on your Wi-Fi.'
              : 'Off. Switch lights and heating through your own Home Assistant box on your Wi-Fi.'
          }
          href="/settings/connections/smart-home"
        />
      </Section>
      <SourcesSection onChanged={() => {}} />
    </Page>
  );
}
