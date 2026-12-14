import { useState } from 'react';
import { View } from 'react-native';

import { formatMinutes, parseTime } from '@/engine/place-logic';
import { addPausePlaceHere, pushPauseRules, removePausePlace } from '@/engine/places';
import { onIphone } from '@/engine/platform-text';
import { getSettings, type Settings, updateSettings } from '@/engine/settings';
import { st } from './registry-text';
import { Button, Row, Section, styles } from './ui';
import { AppText, TextButton, TextField, useOnScreen, useSaveOnBlur } from '@/ui';
import { t } from '@/i18n';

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

  // A time that reads is kept when the field is left (or the keyboard closes), not only on Enter.
  // One that does not is shown as wrong, in place, and kept as typed; the other box still saves.
  const [startBad, setStartBad] = useState(false);
  const [endBad, setEndBad] = useState(false);
  const saveTimes = () => {
    const a = parseTime(start);
    const b = parseTime(end);
    setStartBad(a === null);
    setEndBad(b === null);
    const patch: Partial<Settings> = {};
    if (a !== null) {
      setStart(formatMinutes(a));
      if (a !== getSettings().quietStart) patch.quietStart = a;
    }
    if (b !== null) {
      setEnd(formatMinutes(b));
      if (b !== getSettings().quietEnd) patch.quietEnd = b;
    }
    if (Object.keys(patch).length) set(patch);
  };
  const saveOnBlur = useSaveOnBlur(saveTimes);
  const timeError =
    startBad || endBad
      ? `${startBad && endBad ? 'Start and end times' : startBad ? 'Start time' : 'End time'} not saved: use a time like 22:00 or 7:30.`
      : null;
  useOnScreen(
    'error:quiet-hours-time',
    timeError && `Error under the quiet hours boxes: ${timeError}`,
  );

  const pauseHere = () => {
    const p = addPausePlaceHere(name);
    if (!p) {
      setMsg(t('Location unknown. Allow location for Sidekick, start listening, then try again.'));
      return;
    }
    setMsg('');
    setName('');
    setS(getSettings());
  };

  const times = (
    <>
      <View style={styles.itemRow}>
        <TextField
          containerStyle={styles.flex}
          value={start}
          onChangeText={(v) => {
            setStart(v);
            setStartBad(false);
          }}
          {...saveOnBlur}
          placeholder="22:00"
          accessibilityLabel={st('quiet_hours_start').label}
        />
        <AppText> {t('to')} </AppText>
        <TextField
          containerStyle={styles.flex}
          value={end}
          onChangeText={(v) => {
            setEnd(v);
            setEndBad(false);
          }}
          {...saveOnBlur}
          placeholder="07:00"
          accessibilityLabel={st('quiet_hours_end').label}
        />
      </View>
      {timeError ? (
        <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
          {timeError}
        </AppText>
      ) : null}
    </>
  );
  const note = msg ? (
    <AppText variant="bodySmall" tone="muted">
      {msg}
    </AppText>
  ) : null;

  // iPhone: nothing listens in the background, so there is nothing to pause (ADR 0006).
  if (onIphone()) return null;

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
            accessibilityLabel={t('Delete {name}', { name: p.name })}
            danger
          />
        </View>
      ))}
    </Section>
  );
}
