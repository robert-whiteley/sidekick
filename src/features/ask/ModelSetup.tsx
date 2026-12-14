import { useState } from 'react';
import { View } from 'react-native';

import { t } from '@/i18n';
import SidekickNative from '../../../modules/sidekick-native';
import { downloadFile, isDownloaded } from '@/engine/downloads';
import { allRequiredFiles } from '@/engine/llm-candidates';
import { friendlyMessage } from '@/engine/friendly-error';
import { errorLabel } from '@/engine/log';
import { AppText, Button, makeStyles, ProgressBar, radius, space, useOnScreen } from '@/ui';

/** First run: fetch the AI model once. After this Sidekick never needs the internet. */
export function ModelSetup({ onReady }: { onReady: () => void }) {
  const files = allRequiredFiles(SidekickNative.getDeviceInfo().soc).filter(
    (f) => !isDownloaded(f),
  );
  const bytes = files.reduce((n, f) => n + f.bytes, 0);
  const size =
    bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;
  const [status, setStatus] = useState('');
  const [fraction, setFraction] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      for (const [i, f] of files.entries()) {
        await downloadFile(f, (msg, fr) => {
          setStatus(
            files.length > 1
              ? t('File {i} of {n}: {status}', { i: i + 1, n: files.length, status: msg })
              : msg,
          );
          setFraction(fr);
        });
      }
      onReady();
    } catch (e) {
      console.log(`[model-setup] download failed: ${errorLabel(e)}`);
      setError(friendlyMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const styles = useStyles();
  useOnScreen(
    'setup:model',
    `Card "One-time setup": downloads the AI once (${size})${busy ? `; ${status || 'starting'}` : ' [Download]'}${error ? `; error: ${error}` : ''}`,
  );
  return (
    <View style={styles.card}>
      <AppText variant="title">{t('One-time setup')}</AppText>
      <AppText>
        {t('Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.', {
          size,
        })}
      </AppText>
      {busy ? (
        <>
          <ProgressBar fraction={fraction} label={t('Download progress')} />
          <AppText>{status || t('Starting…')}</AppText>
        </>
      ) : (
        <Button title={t('Download')} variant="filled" block onPress={() => void start()} />
      )}
      {error ? (
        <>
          <AppText tone="danger">{error}</AppText>
          <Button title={t('Try again')} variant="filled" block onPress={() => void start()} />
        </>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: {
    margin: space.xl,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    gap: space.md,
  },
}));
