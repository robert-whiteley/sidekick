import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import SidekickNative from '../../modules/sidekick-native';
import { isDownloaded } from '@/engine/downloads';
import { useIntentEntry } from '@/engine/app-intents';
import { parseEntry } from '@/engine/entry-points';
import { allRequiredFiles } from '@/engine/llm-candidates';
import { OBSOLETE_MODEL_PATHS } from '@/engine/models';
import { modelsDir } from '@/engine/paths';
import { AskScreen } from '@/features/ask/AskScreen';
import { startIntegrations } from '@/engine/actions';
import { onLlmLoaded } from '@/engine/llm';
import { startLanguagePacks } from '@/engine/language-packs';
import { noteLlmLoaded, startModelUpdates } from '@/engine/model-updates';
import { startMemorySampler } from '@/engine/app-status';
import { startQuickFixes } from '@/engine/quick-fixes';
import { startWave2 } from '@/engine/wave2-start';
import { startWearRelay } from '@/features/ask/wear-relay';
import { startStorageMonitor } from '@/engine/storage-monitor';
import { startMemoryPressure } from '@/engine/memory-pressure';
import { FirstRun } from '@/features/onboarding/FirstRun';
import { checkWhatsNew } from '@/content/whats-new-notice';
import { startStepSampler } from '@/integrations/extras';
import { startOnlineQueue } from '@/engine/online-queue';
import { startRoutines } from '@/engine/routines';
import { startLocationMemory } from '@/engine/location';
import { applySpeechModel } from '@/engine/language';
import { runAfterFirstFrame } from '@/engine/after-first-frame';
import { startTimes } from '@/engine/start-times';

function modelsReady() {
  return allRequiredFiles(SidekickNative.getDeviceInfo().soc).every(isDownloaded);
}

export default function HomeScreen() {
  startTimes.mark('home screen');
  const [ready, setReady] = useState(modelsReady);
  // sidekick://?entry=listen|capture|screen from the tile, widget or phone assistant.
  const linkEntry = parseEntry(useLocalSearchParams());
  // iPhone: Siri, Shortcuts, the Action Button (app-intents/). Back to this screen first.
  const [intentEntry, intentDone] = useIntentEntry(ready, () => {
    if (router.canDismiss()) router.dismissAll();
  });
  const entry = intentEntry ?? linkEntry;
  // Cleared once handled, so the same link (e.g. a widget button) works again next time.
  const entryDone = useCallback(() => {
    intentDone();
    router.setParams({ entry: undefined, t: undefined });
  }, [intentDone]);
  // Model updates (Automatic / Ask me / Off) and storage cleanup run once the models are in.
  // They start after the chat is drawn and the first touches are handled, a step at a time
  // (after-first-frame.ts), so typing and the camera never wait behind them.
  useEffect(() => {
    if (!ready) return;
    return runAfterFirstFrame(
      [
        () => {
          checkWhatsNew();
          applySpeechModel();
          // Once the current models are in place, free the space used by ones earlier versions fetched.
          for (const p of OBSOLETE_MODEL_PATHS) SidekickNative.deleteFile(`${modelsDir()}/${p}`);
        },
        () => onLlmLoaded(noteLlmLoaded),
        startModelUpdates,
        startQuickFixes,
        startStorageMonitor,
        startMemorySampler,
        startMemoryPressure,
        startIntegrations,
        startStepSampler,
        startRoutines,
        startOnlineQueue,
        startLanguagePacks,
        startLocationMemory,
        startWave2,
        startWearRelay,
      ],
      () => startTimes.mark('deferred start done'),
    );
  }, [ready]);
  if (ready) return <AskScreen entry={entry} onEntryHandled={entryDone} />;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <FirstRun onReady={() => setReady(true)} />
    </SafeAreaView>
  );
}
