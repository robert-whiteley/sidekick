import { router } from 'expo-router';
import { useState } from 'react';

import {
  deleteAllData,
  exportAllData,
  exportCutOff,
  exportedText,
  exportFailedText,
} from '@/engine/data-export';
import { askToDelete } from '@/engine/delete-plans';
import { deleteRange } from '@/memory/store';
import { ExportProgress, useExport } from './ExportProgress';
import { DeleteBySource } from './SourcesSection';
import { st } from './registry-text';
import { Button, Section } from './ui';
import { AppText } from '@/ui';
import { t } from '@/i18n';

export function DataSection({ onChanged }: { onChanged: () => void }) {
  const exporting = useExport();
  const [msg, setMsg] = useState(() =>
    exportCutOff()
      ? t(
          'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.',
        )
      : '',
  );

  const exportAll = async () => {
    setMsg(t('Choose a folder for the export…'));
    try {
      const r = await exportAllData();
      setMsg(r ? exportedText(r) : '');
    } catch (e) {
      setMsg(exportFailedText(e));
    }
  };

  const startOfToday = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };

  return (
    <Section title="Your data">
      <Button title={st('backup').label} onPress={() => router.push('/settings/backup')} />
      <Button
        title={st('export_data').label}
        disabled={!!exporting}
        onPress={() => void exportAll()}
      />
      <ExportProgress />
      {/* Right under its button: at the foot of the section it was off the screen. */}
      {msg && !exporting ? <AppText accessibilityLiveRegion="polite">{msg}</AppText> : null}
      <AppText variant="bodySmall" tone="muted">
        {t('The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.')}
      </AppText>
      <Button
        danger
        title={st('delete_last_hour').label}
        onPress={() => {
          const from = Date.now() - 3600_000;
          const to = Date.now() + 60_000;
          void askToDelete({ kind: 'range', from, to, label: 'the last hour' }, async () => {
            await deleteRange(from, to);
            onChanged();
          });
        }}
      />
      <Button
        danger
        title={st('delete_today').label}
        onPress={() => {
          const from = startOfToday();
          const to = Date.now() + 60_000;
          void askToDelete({ kind: 'range', from, to, label: 'today' }, async () => {
            await deleteRange(from, to);
            onChanged();
          });
        }}
      />
      <DeleteBySource onChanged={onChanged} />
      <Button
        danger
        title={st('delete_everything').label}
        onPress={() => void askToDelete({ kind: 'everything' }, deleteAllData)}
      />
    </Section>
  );
}
