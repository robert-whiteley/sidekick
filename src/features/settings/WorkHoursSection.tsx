import { useState } from 'react';
import { View } from 'react-native';

import { formatMinutes, parseTime } from '@/engine/place-logic';
import { getSettings, type Settings, updateSettings } from '@/engine/settings';
import { st } from './registry-text';
import { Row, Section, styles } from './ui';
import { AppText, TextField, useOnScreen, useSaveOnBlur } from '@/ui';
import { t } from '@/i18n';

/** Working hours, for "when am I free?" (actions.ts readFreeTime). Off: 8:00 to 20:00 every day. */
export function WorkHoursSection() {
  const [s, setS] = useState<Settings>(getSettings());
  const [start, setStart] = useState(formatMinutes(s.workStart));
  const [end, setEnd] = useState(formatMinutes(s.workEnd));
  const [startBad, setStartBad] = useState(false);
  const [endBad, setEndBad] = useState(false);

  const set = (patch: Partial<Settings>) => setS(updateSettings(patch));

  // As the quiet hours boxes: a time that reads is kept when the field is left.
  const saveTimes = () => {
    const a = parseTime(start);
    const b = parseTime(end);
    setStartBad(a === null);
    setEndBad(b === null);
    const patch: Partial<Settings> = {};
    if (a !== null) {
      setStart(formatMinutes(a));
      if (a !== getSettings().workStart) patch.workStart = a;
    }
    if (b !== null) {
      setEnd(formatMinutes(b));
      if (b !== getSettings().workEnd) patch.workEnd = b;
    }
    if (Object.keys(patch).length) set(patch);
  };
  const saveOnBlur = useSaveOnBlur(saveTimes);
  const timeError =
    startBad || endBad
      ? `${startBad && endBad ? 'Start and end times' : startBad ? 'Start time' : 'End time'} not saved: use a time like 9:00 or 17:30.`
      : null;
  useOnScreen(
    'error:work-hours-time',
    timeError && `Error under the working hours boxes: ${timeError}`,
  );

  return (
    <Section title="Calendar">
      <Row {...st('work_hours')} value={s.workHours} onChange={(v) => set({ workHours: v })} />
      {s.workHours ? (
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
              placeholder="09:00"
              accessibilityLabel={st('work_hours_start').label}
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
              placeholder="17:00"
              accessibilityLabel={st('work_hours_end').label}
            />
          </View>
          {timeError ? (
            <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
              {timeError}
            </AppText>
          ) : null}
        </>
      ) : null}
    </Section>
  );
}
