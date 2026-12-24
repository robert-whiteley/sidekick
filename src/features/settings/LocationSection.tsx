import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { NamedPlace } from '@/engine/location-logic';
import { hasLocationPermission, refreshPlaces } from '@/engine/location-track';
import { askLocationPermission } from '@/engine/places';
import { askToDelete } from '@/engine/delete-plans';
import { getSettings, type Settings, updateSettings } from '@/engine/settings';
import {
  clearTrack,
  deletePlace,
  namedPlaces,
  renamePlace,
  trackSize,
} from '@/memory/places-store';
import { st } from './registry-text';
import { Button, confirm, Row, Section, styles } from './ui';
import { AppText, TextButton, TextField, useSaveOnBlur } from '@/ui';
import { t } from '@/i18n';

/** The box for a place's new name: kept when it is left or the keyboard closes, as on Enter. */
function RenameField({ place, onDone }: { place: NamedPlace; onDone: (renamed: boolean) => void }) {
  const [name, setName] = useState(place.name);
  const done = useRef(false);
  const save = useSaveOnBlur(() => {
    if (done.current) return;
    done.current = true;
    const n = name.trim();
    if (!n || n === place.name) return onDone(false);
    renamePlace(place.id, n)
      .catch(() => {})
      .finally(() => onDone(true));
  });
  return (
    <TextField
      containerStyle={styles.flex}
      value={name}
      onChangeText={setName}
      {...save}
      autoFocus
      accessibilityLabel={t('New name for {name}', { name: place.name })}
    />
  );
}

/** Location memory: the switch, the permission, places you named, and deleting the history. */
export function LocationSection() {
  const [s, setS] = useState<Settings>(getSettings());
  const [allowed, setAllowed] = useState(hasLocationPermission());
  const [places, setPlaces] = useState<NamedPlace[]>([]);
  const [count, setCount] = useState(0);
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);

  const load = useCallback(() => {
    namedPlaces()
      .then(setPlaces)
      .catch(() => setPlaces([]));
    trackSize()
      .then(setCount)
      .catch(() => setCount(0));
  }, []);
  useEffect(load, [load]);

  const allow = async () => {
    setAllowed(await askLocationPermission().catch(() => false));
  };

  return (
    <Section title="Location">
      <Row
        {...st('location_memory')}
        value={s.locationMemory}
        onChange={(v) => setS(updateSettings({ locationMemory: v }))}
      />
      {!allowed ? (
        <>
          <AppText variant="bodySmall" tone="muted">
            {t('Location isn’t allowed for Sidekick yet.')}
          </AppText>
          <Button title="Allow location" onPress={allow} />
        </>
      ) : null}
      <AppText>{t('Your places')}</AppText>
      <AppText variant="bodySmall" tone="muted">
        {places.length ? '' : t('Say “this is home” where you are to name a place.')}
      </AppText>
      {places.map((p) =>
        editing?.id === p.id ? (
          <View key={p.id} style={styles.itemRow}>
            <RenameField
              place={p}
              onDone={() => {
                setEditing(null);
                refreshPlaces();
                load();
              }}
            />
          </View>
        ) : (
          <View key={p.id} style={styles.itemRow}>
            <AppText style={styles.flex}>{p.name}</AppText>
            <TextButton
              title="Rename"
              onPress={() => setEditing({ id: p.id, name: p.name })}
              accessibilityLabel={t('Rename {name}', { name: p.name })}
            />
            <TextButton
              title="Delete"
              danger
              accessibilityLabel={t('Delete {name}', { name: p.name })}
              onPress={() =>
                confirm(
                  t('Delete this place?'),
                  t('{name} is forgotten. This can’t be undone.', { name: p.name }),
                  async () => {
                    await deletePlace(p.id);
                    refreshPlaces();
                    load();
                  },
                )
              }
            />
          </View>
        ),
      )}
      <AppText variant="bodySmall" tone="muted">
        {count === 1 ? t('1 position kept.') : count ? t('{n} positions kept.', { n: count }) : ''}
      </AppText>
      <Button
        title={st('delete_location_history').label}
        danger
        onPress={() =>
          void askToDelete({ kind: 'locationHistory' }, async () => {
            await clearTrack();
            load();
          })
        }
      />
    </Section>
  );
}
