import { useState } from 'react';
import { View } from 'react-native';

import { formatMinutes, parseTime } from '@/engine/place-logic';
import { addPausePlaceHere, pushPauseRules, removePausePlace } from '@/engine/places';
import { IPHONE, onIphone } from '@/engine/platform-text';
import { getSettings, type Settings, updateSettings } from '@/engine/settings';
import { st } from './registry-text';
import { Button, Row, Section, styles } from './ui';
import { AppText, TextButton, TextField } from '@/ui';

/** Quiet hours and "pause here" places. Push-to-talk always works. */
export function AutoPauseSection() {
  const [s, setS] = useState<Settings>(getSettings());
  const [start, setStart] = useState(formatMinutes(s.quietStart));
  const [end, setEnd] = useState(formatMinutes(s.quietEnd));
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');

  const set = (patch: Partial<Settings>) => {
    setS(updateSettings(patch));
    pushPauseRules();
  };

  const saveTimes = () => {
    const a = parseTime(start);
    const b = parseTime(end);
    if (a === null || b === null) {
      setMsg('Use times like 22:00 and 07:00.');
      return;
    }
    setMsg('');
    setStart(formatMinutes(a));
    setEnd(formatMinutes(b));
    set({ quietStart: a, quietEnd: b });
  };

  const pauseHere = () => {
    const p = addPausePlaceHere(name);
    if (!p) {
      setMsg('Location unknown. Allow location for Sidekick, start listening, then try again.');
      return;
    }
    setMsg('');
    setName('');
    setS(getSettings());
  };

  const times = (
    <View style={styles.itemRow}>
      <TextField
        containerStyle={styles.flex}
        value={start}
        onChangeText={setStart}
        onEndEditing={saveTimes}
        placeholder="22:00"
        accessibilityLabel={st('quiet_hours_start').label}
      />
      <AppText> to </AppText>
      <TextField
        containerStyle={styles.flex}
        value={end}
        onChangeText={setEnd}
        onEndEditing={saveTimes}
        placeholder="07:00"
        accessibilityLabel={st('quiet_hours_end').label}
      />
    </View>
  );
  const note = msg ? (
    <AppText variant="bodySmall" tone="muted">
      {msg}
    </AppText>
  ) : null;

  // iPhone: nothing listens in the background to pause (ADR 0006); the times still set when
  // "Quiet at night" keeps answers silent.
  if (onIphone())
    return (
      <Section title="Quiet hours">
        <AppText variant="bodySmall" tone="muted">
          {IPHONE.quietHoursSection}
        </AppText>
        {times}
        {note}
      </Section>
    );

  return (
    <Section title="Auto-pause">
      <Row {...st('quiet_hours')} value={s.quietHours} onChange={(v) => set({ quietHours: v })} />
      {s.quietHours && times}
      <AppText>{st('pause_places').label}</AppText>
      <TextField
        value={name}
        onChangeText={setName}
        placeholder="Name, e.g. Work"
        autoCapitalize="words"
      />
      <Button title="Pause listening here" onPress={pauseHere} />
      {note}
      {s.pausePlaces.map((p) => (
        <View key={p.id} style={styles.itemRow}>
          <AppText style={styles.flex}>
            {p.name} ({p.radiusM} m)
          </AppText>
          <TextButton
            title="Delete"
            onPress={() => {
              removePausePlace(p.id);
              setS(getSettings());
            }}
            accessibilityLabel={`Delete ${p.name}`}
            danger
          />
        </View>
      ))}
    </Section>
  );
}
