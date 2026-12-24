import { addNetworkStateListener } from 'expo-network';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';

import SidekickNative from '../../../modules/sidekick-native';
import {
  allowMobileDataOnce,
  arrivedWrong,
  connection,
  DownloadCancelled,
  downloadAll,
  formatTimeLeft,
  isDownloaded,
  type Progress,
  WrongFileError,
} from '@/engine/downloads';
import { allRequiredFiles } from '@/engine/llm-candidates';
import { checkQuickFix, quickFixState } from '@/engine/quick-fixes';
import { getSettings } from '@/engine/settings';
import { formatBytes, spaceNeeded } from '@/engine/storage';
import { diskSpace, reserveBytes } from '@/engine/storage-monitor';
import { friendlyMessage } from '@/engine/friendly-error';
import { errorLabel } from '@/engine/log';
import {
  AppText,
  Button,
  Card,
  firstSentence,
  makeStyles,
  ProgressBar,
  space,
  useOnScreen,
} from '@/ui';
import { markFirstRunDone, runSpeedCheck } from './after-setup';
import { IntegrationPicker } from './IntegrationPicker';
import { EXPLAINER, firstRunStep, type FirstRunStep } from './first-run';
import { t } from '@/i18n';

const PICKER_KEY = 'onboarding.picker.v1';

/** Opens the phone's storage settings (Android), else the app's settings. */
export function openStorageSettings() {
  if (Platform.OS === 'android') {
    Linking.sendIntent('android.settings.INTERNAL_STORAGE_SETTINGS').catch(() =>
      Linking.openSettings(),
    );
  } else {
    void Linking.openSettings();
  }
}

/**
 * First run: nothing to tap. Checks space, downloads the models in the background (the system
 * download carries on with the app closed), explains Sidekick meanwhile, then opens the chat.
 */
export function FirstRun({ onReady }: { onReady: () => void }) {
  const [step, setStep] = useState<FirstRunStep | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState('');
  useOnScreen('error:first-run', error && `Error card on the setup page [Try again]: ${error}`);
  // What Sidekick may use is chosen while the models download; the chat opens when both are done.
  const [downloaded, setDownloaded] = useState(false);
  const [picked, setPicked] = useState(() => !!SidekickNative.kvGet(PICKER_KEY));
  useEffect(() => {
    if (downloaded && picked) onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [downloaded, picked]);
  const mobileAllowed = useRef(false);
  const waitChosen = useRef(false);
  const gotBytes = useRef(0);
  const running = useRef<{ wifiOnly: boolean; stop: boolean } | null>(null);

  const [files] = useState(() =>
    allRequiredFiles(SidekickNative.getDeviceInfo().soc).filter((f) => !isDownloaded(f)),
  );
  const total = files.reduce((n, f) => n + f.bytes, 0);

  // Setup can't finish without the right file. If the source changed, only a quick fix helps, and
  // the usual look for one starts after setup: so look now, under the same rules (quick-fixes.ts:
  // the switch on, Wi-Fi, at most every 6 h).
  const [fix, setFix] = useState<'looking' | 'waiting' | null>(null);
  const lookForFix = useCallback(async () => {
    let looked = false;
    await checkQuickFix(Date.now(), () => {
      looked = true;
      setFix('looking');
    });
    if (quickFixState().waiting) setFix('waiting');
    else if (looked) setFix(null);
  }, []);

  const start = useCallback(
    (wifiOnly: boolean) => {
      // Already downloading the same way: nothing to do. Switching (Wi-Fi only -> any network)
      // stops the queued jobs and starts them again allowing mobile data.
      if (running.current && running.current.wifiOnly === wifiOnly) return;
      if (running.current) running.current.stop = true;
      const run = { wifiOnly, stop: false };
      running.current = run;
      setError('');
      const onProgress = (p: Progress) => {
        gotBytes.current = p.bytes;
        setProgress(p);
      };
      downloadAll(files, onProgress, wifiOnly, () => run.stop).then(
        () => {
          if (run.stop) return;
          markFirstRunDone();
          void runSpeedCheck();
          setDownloaded(true);
        },
        (e) => {
          if (e instanceof DownloadCancelled || run.stop) return;
          running.current = null;
          console.log(`[first-run] download failed: ${errorLabel(e)}`);
          setError(friendlyMessage(e));
          if (e instanceof WrongFileError) void lookForFix();
        },
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // [asked]: the person pressed Try again. By itself it never fetches a wrong file once more.
  const decide = useCallback(
    async (asked = false) => {
      if (!asked && files.some(arrivedWrong)) {
        if (running.current) return;
        setError(friendlyMessage(new WrongFileError('')));
        void lookForFix();
        return;
      }
      const { free } = diskSpace();
      const net = await connection();
      const s = firstRunStep({
        // What is already downloaded (partly) doesn't need the space again.
        neededBytes: spaceNeeded(files) - gotBytes.current,
        freeBytes: free,
        reserveBytes: reserveBytes(),
        wifi: net.wifi,
        mobilePref: waitChosen.current ? 'off' : (getSettings().mobileDataDownloads ?? 'ask'),
        mobileAllowed: mobileAllowed.current,
      });
      setStep(s);
      if (s.step !== 'short-space') start(s.wifiOnly);
    },
    [start, files, lookForFix],
  );

  useEffect(() => {
    void decide();
    const app = AppState.addEventListener('change', (st) => st === 'active' && void decide());
    const net = addNetworkStateListener(() => void decide());
    return () => {
      app.remove();
      net.remove();
    };
  }, [decide]);

  const bg = useBg().bg;
  const fraction = progress && progress.total > 0 ? progress.bytes / progress.total : 0;
  const status = !progress
    ? t('Starting…')
    : progress.text && fraction >= 0.999
      ? progress.text
      : progress.waiting
        ? step?.step === 'ask-mobile' || (step?.step === 'download' && step.wifiOnly)
          ? t('Waiting for Wi-Fi…')
          : t('Waiting for an internet connection…')
        : formatTimeLeft(progress.secondsLeft);

  return (
    <ScrollView style={bg} contentContainerStyle={styles.page}>
      <AppText variant="headline">{t('Getting Sidekick ready')}</AppText>
      <AppText tone="muted">
        {t('A one-time download of {size}; you can leave the app while it runs.', {
          size: formatBytes(total),
        })}
      </AppText>

      {step?.step === 'short-space' ? (
        <Card>
          <AppText>
            {t('Sidekick needs {size} more free space on this phone.', {
              size: formatBytes(step.shortBy),
            })}
          </AppText>
          <Button
            title="Open storage settings"
            variant="filled"
            block
            onPress={openStorageSettings}
          />
        </Card>
      ) : (
        <View style={styles.progress}>
          <ProgressBar fraction={fraction} label="Download progress" />
          <AppText variant="bodySmall" tone="muted">
            {Math.floor(fraction * 100)}% · {status}
          </AppText>
        </View>
      )}

      {step?.step === 'ask-mobile' ? (
        <Card>
          <AppText>
            {t('Download {size} now on mobile data, or wait for Wi-Fi?', {
              size: formatBytes(Math.max(0, total - (progress?.bytes ?? 0))),
            })}
          </AppText>
          <View style={styles.row}>
            <Button
              title="Wait for Wi-Fi"
              variant="filled"
              style={styles.flex}
              onPress={() => {
                waitChosen.current = true;
                setStep({ step: 'download', wifiOnly: true });
              }}
            />
            <Button
              title="Download now"
              variant="tonal"
              style={styles.flex}
              onPress={() => {
                mobileAllowed.current = true;
                allowMobileDataOnce();
                void decide();
              }}
            />
          </View>
        </Card>
      ) : null}

      {error ? (
        <Card tone="danger">
          <AppText tone="danger">{error}</AppText>
          {fix === 'looking' ? <AppText>{t('Looking for a fix…')}</AppText> : null}
          {fix === 'waiting' ? (
            <AppText>
              {t('A fix for Sidekick was downloaded. Close Sidekick and open it again.')}
            </AppText>
          ) : null}
          <Button title="Try again" variant="filled" block onPress={() => void decide(true)} />
        </Card>
      ) : null}

      {picked ? null : (
        <IntegrationPicker
          onDone={() => {
            SidekickNative.kvSet(PICKER_KEY, String(Date.now()));
            setPicked(true);
          }}
        />
      )}
      {downloaded && !picked ? (
        <AppText tone="muted">{t('Sidekick is ready: choose above, then it opens.')}</AppText>
      ) : null}

      <Explainer brief />
    </ScrollView>
  );
}

/** What Sidekick is, in plain words (also shown from Settings → About). */
export function Explainer({ brief = false }: { brief?: boolean }) {
  // The download page says two things in a sentence each; the rest is behind More.
  const [more, setMore] = useState(!brief);
  const shown = more ? EXPLAINER : EXPLAINER.slice(0, 2);
  return (
    <View style={styles.explainer}>
      {shown.map((s) => (
        <View key={s.title} style={styles.section}>
          <AppText variant="bodyStrong">{t(s.title)}</AppText>
          <AppText tone="muted">{more ? t(s.body) : firstSentence(t(s.body))}</AppText>
        </View>
      ))}
      {more ? null : <Button title="More" variant="text" onPress={() => setMore(true)} />}
    </View>
  );
}

const useBg = makeStyles((c) => ({ bg: { backgroundColor: c.bg } }));

const styles = StyleSheet.create({
  page: { padding: space.xl, gap: space.lg },
  progress: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
  explainer: { gap: space.lg, marginTop: space.md },
  section: { gap: space.xs },
});
