import { useState } from 'react';
import { View } from 'react-native';

import { t } from '@/i18n';
import SidekickNative from '../../../modules/sidekick-native';
import { downloadFile, isDownloaded } from '@/engine/downloads';
import { allRequiredFiles } from '@/engine/llm-candidates';
import { errorDetailsFor } from '@/engine/error-details';
import {
  AppText,
  Button,
  ErrorDetailsButton,
  makeStyles,
  ProgressBar,
  radius,
  space,
  useOnScreen,
} from '@/ui';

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
  const [errorObj, setErrorObj] = useState<unknown>(null);

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      for (const [i, f] of files.entries()) {
        await downloadFile(f, (t, fr) => {
          setStatus(files.length > 1 ? `File ${i + 1} of ${files.length}: ${t}` : t);
          setFraction(fr);
        });
      }
      onReady();
    } catch (e) {
      setErrorObj(e);
      setError(e instanceof Error ? e.message : String(e));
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
      <AppText variant="title">One-time setup</AppText>
      <AppText>
        Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.
      </AppText>
      {busy ? (
        <>
          <ProgressBar fraction={fraction} label="Download progress" />
          <AppText>{status || 'Starting…'}</AppText>
        </>
      ) : (
        <Button title={t('Download')} variant="filled" block onPress={() => void start()} />
      )}
      {error ? (
        <>
          <AppText tone="danger">{error}</AppText>
          <ErrorDetailsButton details={() => errorDetailsFor('model download', errorObj)} />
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
