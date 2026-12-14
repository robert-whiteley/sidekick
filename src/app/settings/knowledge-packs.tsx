import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { Page } from '@/features/settings/Page';
import { pageText } from '@/features/settings/registry-text';
import { Section } from '@/features/settings/ui';
import { attribution, packSize, sizeNote } from '@/engine/knowledge-packs-logic';
import {
  cancelPack,
  deletePack,
  onKnowledgePacks,
  packsBytes,
  type PackStatus,
  packStatuses,
  startPack,
} from '@/engine/knowledge-packs';
import { formatBytes } from '@/engine/storage';
import { currentSpace } from '@/engine/storage-guard';
import { AppText, Button, ListRow, ProgressBar, showDialog } from '@/ui';
import { t } from '@/i18n';

/**
 * Settings → Assistant → Offline knowledge: the optional packs. Wikipedia, the travel guides and
 * the dictionary; Wikipedia in the app's other languages; the places of a country for "near me"
 * searches. Each row says what it holds and, before the download, its size and where the data is
 * from and its licence; installed, what it takes and Delete. Nothing downloads without a tap, on
 * Wi-Fi unless mobile data is allowed on the dialog. Android only for now.
 */
const GROUPS: { id: PackStatus['pack']['group']; title: string; note?: string }[] = [
  { id: 'reference', title: 'Reference' },
  {
    id: 'languages',
    title: 'Wikipedia in other languages',
    note: 'Used when you ask in that language.',
  },
  {
    id: 'places',
    title: 'Places near you',
    note: 'Cafes, pharmacies, shops and more by country, found near your last known location with no signal. The location stays on this phone. No opening hours or directions: your maps app does those.',
  },
];

export default function KnowledgePacksScreen() {
  const [rows, setRows] = useState<PackStatus[]>(packStatuses);
  useEffect(() => onKnowledgePacks(() => setRows(packStatuses())), []);
  const ios = Platform.OS === 'ios';
  const free = formatBytes(currentSpace().free);

  return (
    <Page title={pageText('knowledgePacks').label}>
      <AppText variant="bodySmall" tone="muted">
        {ios
          ? t('Offline packs are not on the iPhone yet.')
          : t(
              'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.',
            )}
      </AppText>
      {ios ? null : (
        <AppText variant="body">
          {t('Offline knowledge uses {size} on this phone. {free} free.', {
            size: formatBytes(packsBytes()),
            free,
          })}
        </AppText>
      )}
      {ios
        ? null
        : GROUPS.map((g) => {
            const here = rows.filter((r) => r.pack.group === g.id);
            return here.length ? (
              <Section key={g.id} title={g.title}>
                {g.note ? (
                  <AppText variant="bodySmall" tone="muted">
                    {g.note}
                  </AppText>
                ) : null}
                {here.map((r) => (
                  <PackRow key={r.pack.id} r={r} />
                ))}
              </Section>
            ) : null;
          })}
    </Page>
  );
}

function PackRow({ r }: { r: PackStatus }) {
  const { pack } = r;
  const supporting =
    r.phase === 'installed'
      ? `${packSize(pack.installedBytes)} on this phone. ${attribution(pack)}`
      : r.phase === 'downloading'
        ? `${r.waiting ? 'Waiting for Wi-Fi' : `Downloading ${Math.floor(r.fraction * 100)}%`}`
        : `${pack.holds} ${sizeNote(pack)}${r.problem ? ` ${r.problem}` : ''}`;

  const download = async () => {
    const res = await startPack(pack.id);
    if (res === 'needs-wifi')
      showDialog(
        `Download ${pack.name}?`,
        `It is ${packSize(pack.file.bytes)} and you are not on Wi-Fi.`,
        [
          { text: 'Wait for Wi-Fi', style: 'cancel' },
          { text: 'Use mobile data', onPress: () => void startPack(pack.id, true) },
        ],
      );
  };
  const del = () =>
    showDialog(
      `Delete ${pack.name}?`,
      `Frees ${packSize(pack.installedBytes)}. It downloads again if you want it back.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deletePack(pack.id) },
      ],
    );

  const action =
    r.phase === 'installed' ? (
      <Button title="Delete" variant="text" onPress={del} />
    ) : r.phase === 'downloading' ? (
      <Button title="Cancel" variant="text" onPress={() => cancelPack(pack.id)} />
    ) : (
      <Button title="Download" onPress={() => void download()} />
    );
  return (
    <>
      <ListRow title={pack.name} supporting={supporting} trailing={action} />
      {r.phase === 'downloading' ? (
        <ProgressBar fraction={r.fraction} label={t('Downloading {name}', { name: pack.name })} />
      ) : null}
    </>
  );
}
