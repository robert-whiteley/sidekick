import { useState } from 'react';

import { readDeviceProfile } from '@/engine/device-profile';
import { onIphone } from '@/engine/platform-text';
import type { ReadIncomingMode } from '@/engine/hands-free-logic';
import { INTEGRATIONS } from '@/integrations/registry';
import { Page } from '@/features/settings/Page';
import { st } from '@/features/settings/registry-text';
import { SourcesSection } from '@/features/settings/SourcesSection';
import { useSettings } from '@/features/settings/useSettings';
import { ChoiceRow, NavRow, Section } from '@/features/settings/ui';
import { integrationAvailability } from '@/features/settings/connections-logic';

export default function ConnectionsSettings() {
  const [profile] = useState(() => readDeviceProfile());
  const { s: settings, set } = useSettings();
  return (
    <Page title="Connections">
      <Section title="Sending">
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
                    : i.description
              }
              href={{ pathname: '/settings/connections/[id]', params: { id: i.id } }}
            />
          );
        })}
      </Section>
      <SourcesSection onChanged={() => {}} />
    </Page>
  );
}
