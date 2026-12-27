import { useSyncExternalStore } from 'react';

import { exportProgress, onExportProgress, stopExport } from '@/engine/data-export';
import { t } from '@/i18n';
import { AppText } from '@/ui';
import { Button } from './ui';

/** The export going on now, or null; the same one wherever it was started. */
export const useExport = () => useSyncExternalStore(onExportProgress, exportProgress);

/** How far the export is, and Stop. Nothing when none is going on. */
export function ExportProgress() {
  const p = useExport();
  if (!p) return null;
  return (
    <>
      <AppText accessibilityLiveRegion="polite">
        {p.stopping
          ? t('Stopping the export…')
          : p.total
            ? t('Exporting: {done} of {total} files.', {
                done: p.done.toLocaleString(),
                total: p.total.toLocaleString(),
              })
            : t('Collecting your data…')}
      </AppText>
      <AppText variant="bodySmall" tone="muted">
        {t(
          'Keep Sidekick open until it is done: in the background the phone may pause or end the export.',
        )}
      </AppText>
      <Button title={t('Stop the export')} disabled={p.stopping} onPress={stopExport} />
    </>
  );
}
