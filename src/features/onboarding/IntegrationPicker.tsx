import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';

import { type AccessId, accessState, requestAccess } from '@/engine/access';
import { AppText, Button, Card, space, Toggle } from '@/ui';
import { OUTCOME_TEXT, outcomeOf, type PickOutcome, picksFor } from './integration-picker-logic';
import { t } from '@/i18n';

/**
 * First run: what should Sidekick be able to use? Each item the user ticks is asked of the phone
 * one at a time when "Allow" is tapped, never before. Skipping asks nothing; whatever is left
 * asks the first time a request needs it (access.ts), on a card that says why.
 */
export function IntegrationPicker({ onDone }: { onDone: () => void }) {
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const items = picksFor(platform);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [outcome, setOutcome] = useState<Record<string, PickOutcome>>({});
  const [busy, setBusy] = useState(false);

  // Back from the phone's settings: show what was chosen there.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      for (const p of items) {
        const id = p.permission;
        if (!id || outcome[p.id] === undefined || outcome[p.id] === 'allowed') continue;
        void accessState(id).then((st) => {
          if (st === 'allowed') setOutcome((o) => ({ ...o, [p.id]: 'allowed' }));
        });
      }
    });
    return () => sub.remove();
  });

  const allow = async () => {
    setBusy(true);
    for (const p of items) {
      const id: AccessId | null = p.permission;
      if (!ticked[p.id] || !id) continue;
      try {
        if ((await accessState(id)) === 'allowed') {
          setOutcome((o) => ({ ...o, [p.id]: 'allowed' }));
          continue;
        }
        const result = await requestAccess(id);
        setOutcome((o) => ({ ...o, [p.id]: outcomeOf(result, 'ask') }));
        const after = await accessState(id);
        setOutcome((o) => ({ ...o, [p.id]: outcomeOf(result, after) }));
      } catch {
        setOutcome((o) => ({ ...o, [p.id]: 'not-allowed' }));
      }
    }
    setBusy(false);
  };

  const any = items.some((p) => ticked[p.id] && p.permission);
  const asked = Object.values(outcome).length > 0;
  return (
    <Card>
      <AppText variant="bodyStrong">{t('What should Sidekick be able to use?')}</AppText>
      <AppText variant="bodySmall" tone="muted">
        {t(
          'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.',
        )}
      </AppText>
      {items.map((p) => (
        <View key={p.id} style={styles.item}>
          <View style={styles.text}>
            <AppText variant="bodyStrong">{t(p.name)}</AppText>
            <AppText variant="bodySmall" tone="muted">
              {t(p.why)}
            </AppText>
            {outcome[p.id] && outcome[p.id] !== 'none' ? (
              <AppText
                variant="bodySmall"
                tone={outcome[p.id] === 'allowed' ? 'default' : 'danger'}
              >
                {t(OUTCOME_TEXT[outcome[p.id]])}
              </AppText>
            ) : p.permission ? null : (
              <AppText variant="bodySmall" tone="muted">
                {p.noPermission ? t(p.noPermission) : null}
              </AppText>
            )}
            {outcome[p.id] === 'open-settings' || outcome[p.id] === 'not-allowed' ? (
              <Button
                title="Open phone settings"
                variant="text"
                onPress={() => void Linking.openSettings().catch(() => {})}
              />
            ) : null}
          </View>
          {p.permission ? (
            <Toggle
              value={!!ticked[p.id]}
              onChange={(v) => setTicked((prev) => ({ ...prev, [p.id]: v }))}
              accessibilityLabel={t('Allow {name}', { name: t(p.name) })}
            />
          ) : null}
        </View>
      ))}
      <View style={styles.row}>
        <Button
          title={asked ? 'Allow the rest' : 'Allow ticked'}
          variant="filled"
          style={styles.flex}
          disabled={!any || busy}
          onPress={() => void allow()}
        />
        <Button
          title={asked ? 'Done' : 'Not now'}
          variant="tonal"
          style={styles.flex}
          disabled={busy}
          onPress={onDone}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1, gap: space.xxs },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});
