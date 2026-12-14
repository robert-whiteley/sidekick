import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { Page } from '@/features/settings/Page';
import { pageText, st } from '@/features/settings/registry-text';
import { ChoiceRow, Section } from '@/features/settings/ui';
import { useSettings } from '@/features/settings/useSettings';
import {
  cancelPack,
  deletePlan,
  onPacks,
  openVoiceDownloads,
  packRows,
  packsStorage,
  packVoice,
  type PackRow,
  removePack,
  requestPack,
} from '@/engine/language-packs';
import { currentSpace } from '@/engine/storage-guard';
import { formatBytes } from '@/engine/storage';
import { AppText, Button, ListRow, ProgressBar, showDialog } from '@/ui';
import type { VoiceState } from '@/engine/interpreter-logic';
import { t } from '@/i18n';

/**
 * Settings → Assistant → Language packs: every language Sidekick can interpret, what it needs on
 * the phone (size; a model shared by several languages is one download and counts once), whether
 * it is installed, and Download / Delete, with what all of it takes. Texts: the settings registry
 * (language_pack_prefetch, interpreter_languages). iPhone: iOS has the speech itself; no downloads.
 */
export default function LanguagePacksScreen() {
  const { s, set } = useSettings();
  const [rows, setRows] = useState<PackRow[]>(packRows);
  const [voices, setVoices] = useState<Record<string, VoiceState>>({});
  useEffect(() => onPacks(() => setRows(packRows())), []);
  // The phone's own voice for each installed language (Android: asked once per installed pack).
  const installed = rows.filter((r) => r.phase === 'installed' && r.downloadable);
  const key = installed.map((r) => r.pack.code).join(',');
  useEffect(() => {
    let live = true;
    for (const r of installed)
      void packVoice(r.pack.code).then(
        (v) => live && setVoices((o) => ({ ...o, [r.pack.code]: v })),
      );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ios = Platform.OS === 'ios';
  const sorted = [...rows].sort(
    (a, b) =>
      Number(b.phase === 'installed') - Number(a.phase === 'installed') ||
      a.pack.name.localeCompare(b.pack.name),
  );

  return (
    <Page title={pageText('languagePacks').label}>
      <AppText variant="bodySmall" tone="muted">
        {ios
          ? t(
              'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.',
            )
          : t(
              'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.',
            )}
      </AppText>
      {ios ? null : (
        <AppText variant="body">
          {t('Language packs use {size} on this phone. {free} free.', {
            size: formatBytes(packsStorage()),
            free: formatBytes(currentSpace().free),
          })}
        </AppText>
      )}
      <Section title="When you travel">
        <ChoiceRow<'auto' | 'ask' | 'off'>
          {...st('language_pack_prefetch')}
          options={[
            { value: 'auto', label: 'Automatic' },
            { value: 'ask', label: 'Ask me first' },
            { value: 'off', label: 'Off' },
          ]}
          value={s.languagePackPrefetch === 'auto' ? null : s.languagePackPrefetch}
          recommended="auto"
          onChange={(v) => set({ languagePackPrefetch: v ?? 'auto' })}
        />
      </Section>
      <Section title="Languages">
        {sorted.map((r) => (
          <PackListRow key={r.pack.code} r={r} voice={voices[r.pack.code]} />
        ))}
      </Section>
    </Page>
  );
}

function stateText(r: PackRow, voice: VoiceState | undefined): string {
  if (r.builtIn) return r.phase === 'installed' ? 'Heard on this iPhone' : 'Not set up in iOS';
  switch (r.phase) {
    case 'installed': {
      const on = r.onDisk != null ? `${formatBytes(r.onDisk)} on this phone` : 'Installed';
      const v =
        voice === 'download' || voice === 'missing' ? ' · the phone’s voice isn’t installed' : '';
      return `${on}${v}`;
    }
    case 'downloading':
      return `Downloading ${Math.floor(r.fraction * 100)}%`;
    case 'waiting':
      return r.waitWhy ?? 'Waiting for Wi-Fi';
    default:
      return r.size;
  }
}

function PackListRow({ r, voice }: { r: PackRow; voice: VoiceState | undefined }) {
  const { pack } = r;
  const title = pack.own === pack.name ? pack.name : `${pack.name} · ${pack.own}`;
  const supporting = `${stateText(r, voice)}${r.phase === 'installed' && pack.sharedWith.length ? ` · shared with ${pack.sharedWith.slice(0, 3).join(', ')}${pack.sharedWith.length > 3 ? '…' : ''}` : ''}`;
  const del = () => {
    const plan = deletePlan(pack.code);
    if (!plan.ok) return showDialog(`Keep ${pack.name}`, plan.why);
    const also =
      plan.names.length > 1 ? ` It is shared, so ${plan.names.slice(1).join(', ')} go too.` : '';
    showDialog(
      `Delete ${pack.name}?`,
      `Frees ${formatBytes(plan.bytes)}.${also} It downloads again when you need it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void removePack(pack.code) },
      ],
    );
  };
  let action = null;
  if (r.downloadable) {
    if (r.phase === 'idle')
      action = <Button title="Download" onPress={() => void requestPack(pack.code)} />;
    else if (r.phase === 'installed')
      action = <Button title="Delete" variant="text" onPress={del} />;
    else action = <Button title="Cancel" variant="text" onPress={() => cancelPack(pack.code)} />;
    if (r.phase === 'installed' && (voice === 'download' || voice === 'missing'))
      action = (
        <>
          <Button title="Get voice" variant="text" onPress={() => void openVoiceDownloads()} />
          {action}
        </>
      );
  }
  return (
    <>
      <ListRow title={title} supporting={supporting} trailing={action} />
      {r.phase === 'downloading' ? (
        <ProgressBar fraction={r.fraction} label={t('Downloading {name}', { name: pack.name })} />
      ) : null}
    </>
  );
}
