import { friendlyMessage } from '@/engine/friendly-error';
import { router } from 'expo-router';
import { useState } from 'react';

import { deleteAllData, exportAllData } from '@/engine/data-export';
import { askToDelete } from '@/engine/delete-plans';
import { deleteRange } from '@/memory/store';
import { DeleteBySource } from './SourcesSection';
import { st } from './registry-text';
import { Button, Section } from './ui';
import { AppText } from '@/ui';
import { t } from '@/i18n';

export function DataSection({ onChanged }: { onChanged: () => void }) {
  const [msg, setMsg] = useState('');

  const exportAll = async () => {
    setMsg(t('Choose a folder for the export…'));
    try {
      const r = await exportAllData();
      setMsg(r ? t('Exported {n} files to “{folder}”.', { n: r.files, folder: r.folder }) : '');
    } catch (e) {
      setMsg(`${t('Export failed.')} ${friendlyMessage(e)}`);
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
      <Button title={st('export_data').label} onPress={() => void exportAll()} />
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
      {msg ? (
        <AppText variant="bodySmall" tone="muted">
          {msg}
        </AppText>
      ) : null}
    </Section>
  );
}
