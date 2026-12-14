import { useEffect, useState } from 'react';

import {
  type DeviceChoice,
  listInputs,
  listOutputs,
  setAudioOverride,
  setCamera,
  watchDevices,
} from '@/engine/devices';
import { type RowText, st } from './registry-text';
import { ChoiceRow, Section } from './ui';
import { AppText } from '@/ui';
import { t } from '@/i18n';

/** One row of devices: Recommended is the automatic pick; a tap pins another one. */
function DeviceRow(props: {
  text: RowText;
  devices: DeviceChoice[];
  onChange: (key: string | null) => void;
}) {
  const usable = props.devices.filter((d) => d.available);
  const rec = usable.find((d) => d.recommended) ?? usable[0];
  if (!rec) return null;
  const active = usable.find((d) => d.active);
  const unavailable = props.devices.filter((d) => !d.available);
  return (
    <>
      <ChoiceRow
        {...props.text}
        options={usable.map((d) => ({ value: d.key, label: d.name }))}
        value={active && active.key !== rec.key ? active.key : null}
        recommended={rec.key}
        onChange={props.onChange}
      />
      {unavailable.map((d) => (
        <AppText key={d.key} variant="bodySmall" tone="muted">
          {d.name}: {d.why ?? t('not available')}
        </AppText>
      ))}
    </>
  );
}

/** Inputs and outputs, refreshed when something is plugged in or out. */
export function DevicesSection() {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  useEffect(() => watchDevices(refresh), []);
  const safe = <T,>(f: () => T, fallback: T): T => {
    try {
      return f();
    } catch {
      return fallback;
    }
  };
  const inputs = safe(listInputs, { cameras: [], mics: [] });
  const outputs = safe(listOutputs, []);
  return (
    <Section title="Inputs and outputs">
      <DeviceRow
        text={st('camera_device')}
        devices={inputs.cameras}
        onChange={(k) => {
          setCamera(k);
          refresh();
        }}
      />
      <DeviceRow
        text={st('microphone')}
        devices={inputs.mics}
        onChange={(k) => {
          setAudioOverride('input', k);
          refresh();
        }}
      />
      <DeviceRow
        text={st('sound_output')}
        devices={outputs}
        onChange={(k) => {
          setAudioOverride('output', k);
          refresh();
        }}
      />
    </Section>
  );
}
