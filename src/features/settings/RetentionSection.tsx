import { useState } from 'react';

import { getSettings, updateSettings } from '@/engine/settings';
import { applyRetention } from '@/memory/store';
import { PickerRow } from '@/ui';
import { st } from './registry-text';
import { Row, Section } from './ui';

const OPTIONS = [
  { days: 0, label: 'Forever' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
];

export function RetentionSection({ onChanged }: { onChanged: () => void }) {
  const [days, setDays] = useState(getSettings().retentionDays);
  const [sensitive, setSensitive] = useState(getSettings().suggestSensitiveFacts);
  const pick = async (d: number) => {
    setDays(d);
    updateSettings({ retentionDays: d });
    await applyRetention();
    onChanged();
  };
  return (
    <Section title="Memory">
      <PickerRow
        {...st('keep_memories')}
        options={OPTIONS.map((o) => ({ value: o.days, label: o.label }))}
        value={days}
        onChange={(d) => void pick(d)}
      />
      <Row
        {...st('suggest_private_facts')}
        value={sensitive}
        onChange={(v) => {
          setSensitive(v);
          updateSettings({ suggestSensitiveFacts: v });
        }}
      />
    </Section>
  );
}
