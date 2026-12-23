import { friendlyMessage } from '@/engine/friendly-error';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Platform, View } from 'react-native';

import { askToDelete } from '@/engine/delete-plans';
import { DEFAULTS } from '@/engine/settings';
import { BATTERY_FLOORS } from '@/engine/setting-options';
import { Page } from '@/features/settings/Page';
import { useSettings } from '@/features/settings/useSettings';
import { Button, ChoiceRow, Row, Section, styles } from '@/features/settings/ui';
import {
  addPhotoFolder,
  chooseMorePhotos,
  PHOTO_FOLDERS,
  removePhotoFolder,
  galleryStats,
  type GalleryStats,
  photoAccess,
  type PhotoAccess,
  removePhotoIndex,
  setPhotoSearch,
} from '@/memory/gallery';
import { BYTES_PER_PHOTO } from '@/memory/gallery-logic';
import {
  countKind,
  fileLabel,
  folderLabel,
  PICK_START,
  pickFiles,
  pickFolder,
  removeFolder,
  removePickedFile,
  stopFolders,
  syncNow,
} from '@/memory/sources';
import { AppText, TextButton } from '@/ui';
import { errorLabel } from '@/engine/log';
import { st } from '@/features/settings/registry-text';
import { t } from '@/i18n';

const isAndroid = Platform.OS === 'android';

const ACCESS: Record<PhotoAccess, string> = {
  all: 'All photos allowed.',
  limited: 'Only the photos you chose are allowed.',
  none: 'Not allowed.',
};

const MIN_BATTERY = DEFAULTS.indexMinBattery;
const n = (x: number) => x.toLocaleString();
const mb = (n: number) => `${Math.max(1, Math.round((n * BYTES_PER_PHOTO) / 1e6))} MB`;

/**
 * Settings → Phone search: which photos and files Sidekick may search. Nothing is searched until
 * the user allows it here; turning a part off or removing a folder deletes what was read from it.
 */
export default function PhoneSearchScreen() {
  const { s, set } = useSettings();
  const [access, setAccess] = useState<PhotoAccess>('none');
  const [stats, setStats] = useState<GalleryStats>({ photos: 0, read: 0, done: 0, failed: 0 });
  const [passages, setPassages] = useState(0);
  const [msg, setMsg] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [a, g, f] = await Promise.all([photoAccess(), galleryStats(), countKind('file')]);
      setAccess(a);
      setStats(g);
      setPassages(f);
    } catch (e) {
      console.log(`[phone-search] settings: ${errorLabel(e)}`);
    }
  }, []);

  // Coming back from the phone's settings or a picker.
  useFocusEffect(
    useCallback(() => {
      void refresh();
      const sub = AppState.addEventListener('change', (st) => {
        if (st === 'active') void refresh();
      });
      return () => sub.remove();
    }, [refresh]),
  );

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setMsg(`${label}…`);
    try {
      await fn();
      setMsg('');
    } catch (e) {
      setMsg(`${label} ${t('failed.')} ${friendlyMessage(e)}`);
    }
    await refresh();
  };

  const togglePhotos = (on: boolean) => {
    if (on && isAndroid)
      // No Photos permission on Android: start with the camera folder in the system picker.
      return void run('Adding photos', async () => {
        await setPhotoSearch(true);
        await addPhotoFolder(PHOTO_FOLDERS.camera);
      });
    if (on)
      return void run('Asking for photos', async () => {
        if ((await setPhotoSearch(true)) === 'none') throw new Error('permission was not given');
      });
    void askToDelete({ kind: 'photos', again: false }, () =>
      run('Deleting the photo index', () => setPhotoSearch(false)),
    );
  };

  const toggleFolders = (on: boolean) => {
    if (on) return set({ sourceFolders: true });
    void askToDelete({ kind: 'folderSource' }, () => run('Deleting the file index', stopFolders));
  };

  const addFolder = (start?: string) =>
    void run('Adding folder', async () => {
      if (await pickFolder(start)) await syncNow('folders');
    });

  const photoStatus =
    stats.photos > 0
      ? `${n(stats.done)} of ${n(stats.photos)} photos ready, ${n(stats.read)} searchable by their words (${mb(stats.photos)}).${stats.failed ? ` ${n(stats.failed)} couldn't be read.` : ''}`
      : '';

  return (
    <Page title="Phone search">
      <Section title="Photos">
        <Row {...st('search_photos')} value={s.sourceGallery} onChange={togglePhotos} />
        {s.sourceGallery && photoStatus ? (
          <AppText variant="bodySmall" tone="muted">
            {photoStatus}
          </AppText>
        ) : null}
        {s.sourceGallery ? (
          <>
            {isAndroid ? (
              <>
                {s.photoFolderUris.map((uri) => (
                  <View key={uri} style={styles.itemRow}>
                    <AppText style={styles.flex} numberOfLines={1}>
                      {folderLabel(uri)}
                    </AppText>
                    <TextButton
                      title="Remove"
                      onPress={() =>
                        void askToDelete({ kind: 'photoFolder', label: folderLabel(uri) }, () =>
                          run('Removing folder', () => removePhotoFolder(uri)),
                        )
                      }
                      accessibilityLabel={t('Remove photo folder {name}', {
                        name: folderLabel(uri),
                      })}
                      danger
                    />
                  </View>
                ))}
                <Button
                  title="Add camera photos"
                  onPress={() =>
                    void run('Adding photos', () => addPhotoFolder(PHOTO_FOLDERS.camera))
                  }
                />
                <Button
                  title="Add screenshots"
                  onPress={() =>
                    void run('Adding screenshots', () => addPhotoFolder(PHOTO_FOLDERS.screenshots))
                  }
                />
                <Button
                  title="Add another photo folder"
                  onPress={() => void run('Adding photos', () => addPhotoFolder())}
                />
              </>
            ) : (
              <AppText variant="bodySmall" tone="muted">
                {ACCESS[access]}
              </AppText>
            )}
            {!isAndroid && access !== 'none' ? (
              <Button
                title={access === 'limited' ? 'Choose which photos' : 'Allow only some photos'}
                onPress={() => void run('Choosing photos', chooseMorePhotos)}
              />
            ) : null}
            <Button
              danger
              title={st('remove_photo_index').label}
              onPress={() =>
                void askToDelete({ kind: 'photos', again: true }, () =>
                  run('Removing', removePhotoIndex),
                )
              }
            />
          </>
        ) : null}
      </Section>

      <Section title="Folders and files">
        <Row {...st('folders_source')} value={s.sourceFolders} onChange={toggleFolders} />
        {s.sourceFolders ? (
          <AppText variant="bodySmall" tone="muted">
            {passages === 1 ? t('1 passage read.') : t('{n} passages read.', { n: passages })}
          </AppText>
        ) : null}
        {s.sourceFolders ? (
          <>
            {s.folderUris.map((uri) => (
              <View key={uri} style={styles.itemRow}>
                <AppText style={styles.flex} numberOfLines={1}>
                  {folderLabel(uri)}
                </AppText>
                <TextButton
                  title="Remove"
                  onPress={() =>
                    void askToDelete({ kind: 'folder', label: folderLabel(uri) }, () =>
                      run('Removing folder', () => removeFolder(uri)),
                    )
                  }
                  accessibilityLabel={t('Remove folder {name}', { name: folderLabel(uri) })}
                  danger
                />
              </View>
            ))}
            {s.fileUris.map((uri) => (
              <View key={uri} style={styles.itemRow}>
                <AppText style={styles.flex} numberOfLines={1}>
                  {fileLabel(uri)}
                </AppText>
                <TextButton
                  title="Remove"
                  onPress={() =>
                    void askToDelete({ kind: 'pickedFile', label: fileLabel(uri) }, () =>
                      run('Removing file', () => removePickedFile(uri)),
                    )
                  }
                  accessibilityLabel={t('Remove file {name}', { name: fileLabel(uri) })}
                  danger
                />
              </View>
            ))}
            {isAndroid ? (
              <Button title="Add Documents" onPress={() => addFolder(PICK_START.documents)} />
            ) : null}
            <Button
              title={isAndroid ? 'Add files from Downloads' : 'Add files'}
              onPress={() => void run('Adding files', () => pickFiles(PICK_START.downloads))}
            />
            <Button title="Add another folder" onPress={() => addFolder()} />
            {s.folderUris.length + s.fileUris.length > 0 ? (
              <Button
                title="Read them again now"
                onPress={() => void run('Reading', () => syncNow('folders'))}
              />
            ) : null}
          </>
        ) : null}
      </Section>

      <Section title="Reading">
        <Row
          {...st('pause_phone_search')}
          value={s.searchPaused}
          onChange={(v) => set({ searchPaused: v })}
        />
        <Row
          {...st('read_photos_on_battery')}
          value={s.indexOnBattery}
          onChange={(v) => set({ indexOnBattery: v })}
        />
        {s.indexOnBattery ? (
          <ChoiceRow
            {...st('lowest_battery_for_reading')}
            options={BATTERY_FLOORS.map((v) => ({ value: v, label: `${v}%` }))}
            value={s.indexMinBattery === MIN_BATTERY ? null : s.indexMinBattery}
            recommended={MIN_BATTERY}
            onChange={(v) => set({ indexMinBattery: v ?? MIN_BATTERY })}
          />
        ) : null}
      </Section>
      {msg ? (
        <AppText variant="bodySmall" tone="muted">
          {msg}
        </AppText>
      ) : null}
    </Page>
  );
}
