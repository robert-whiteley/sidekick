import { useKeepAwake } from 'expo-keep-awake';
import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AppState,
  Linking,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import SidekickNative from '../../../modules/sidekick-native';
import {
  captionPrefs,
  captions,
  keepCaptions,
  needsSettings,
  saveCaptionPrefs,
  startCaptions,
  stopCaptions,
} from '@/engine/captions';
import { CAPTION_SIZES, captionsFooter, stepSize } from '@/engine/captions-logic';
import { captionSource, setCaptionSource } from '@/engine/captions-state';
import { askingPermission } from '@/engine/permission-guard';
import { interpretLanguage } from '@/engine/interpreter-logic';
import {
  canSubtitlePlaying,
  onSubtitlesChange,
  startSubtitles,
  stopSubtitles,
  subtitlesOn,
} from '@/engine/subtitles';
import { type CaptionSource, PLAYING_NOTE, subtitlesTitle } from '@/engine/subtitles-logic';
import { errorLabel } from '@/engine/log';
import { getSettings } from '@/engine/settings';
import { AppText, ForceScheme, IconButton, space, TextButton, useColors } from '@/ui';
import { t } from '@/i18n';

/** The captions' own version, so the screen redraws when a line or a word arrives. */
let version = 0;
captions.subscribe(() => {
  version++;
});
const useCaptions = () =>
  useSyncExternalStore(
    (l) => captions.subscribe(l),
    () => version,
  );

/**
 * Live captions: what is being said, as large text, as it is heard. For someone who is hard of
 * hearing. The screen stays awake, the text size is the user's (A− / A+), high contrast is white
 * on black, and a change of speaker starts a new paragraph with who is talking. It hears only
 * while it is in front; nothing is saved unless Keep is tapped.
 *
 * The same screen shows subtitles of what the phone is playing (subtitles.ts) when it was opened
 * for that, or switched to "Phone audio" below: Android asks each time it starts, so it starts
 * from the user's request or tap only, never again by itself after the app was left.
 */
export function CaptionsScreen() {
  const [prefs, setPrefs] = useState(captionPrefs);
  return (
    <ForceScheme scheme={prefs.highContrast ? 'dark' : null}>
      <Captions
        prefs={prefs}
        setPrefs={(p) => {
          setPrefs(p);
          saveCaptionPrefs(p);
        }}
      />
    </ForceScheme>
  );
}

function Captions({
  prefs,
  setPrefs,
}: {
  prefs: { size: number; highContrast: boolean };
  setPrefs: (p: { size: number; highContrast: boolean }) => void;
}) {
  useKeepAwake();
  useCaptions();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [kept, setKept] = useState<'no' | 'saving' | 'yes'>('no');
  const ios = Platform.OS === 'ios';
  const offRecord = getSettings().offTheRecord;
  const [source, setSource] = useState<CaptionSource>(captionSource);
  const playing = source.kind === 'playing';
  const running = useSyncExternalStore(onSubtitlesChange, subtitlesOn);

  // Hears only while the screen is in front: leaving it, or the app, stops the microphone.
  useEffect(() => {
    if (playing) return;
    const start = () =>
      void startCaptions()
        .then(setProblem)
        .catch((e) => {
          console.log(`[captions] did not start: ${errorLabel(e)}`);
          setProblem(t('Captions could not start.'));
        });
    start();
    // Our own microphone question puts the app behind for a moment: that is the dialog, not
    // the user leaving, so it neither stops nor starts anything (it would loop, and ask again).
    const sub = AppState.addEventListener('change', (s) => {
      if (askingPermission()) return;
      if (s === 'active') start();
      else stopCaptions();
    });
    return () => {
      sub.remove();
      stopCaptions();
    };
  }, [playing]);

  const startPlaying = () => {
    setProblem(null);
    beginPlaying();
  };
  const beginPlaying = () =>
    void startSubtitles()
      .then(setProblem)
      .catch((e) => {
        console.log(`[subtitles] did not start: ${errorLabel(e)}`);
        setProblem(t('Subtitles could not start. Tap Start to try again.'));
      });
  // What the phone plays: started once when the screen opens for it (Android then asks). With
  // the app left behind, it stops and stays stopped: starting again means asking again, which
  // only the user's tap does. (Android's prompt itself puts the app behind for a moment: nothing
  // runs yet then, so there is nothing to stop.)
  useEffect(() => {
    if (!playing) return;
    setCaptionSource(source);
    beginPlaying();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && subtitlesOn()) stopSubtitles('the app was left');
    });
    return () => {
      sub.remove();
      stopSubtitles('the screen was closed');
      setCaptionSource({ kind: 'mic' });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const bg = prefs.highContrast ? c.media : c.bg;
  const fg = prefs.highContrast ? c.onMedia : c.text;
  const size = prefs.size;
  const words = { color: fg, fontSize: size, lineHeight: Math.round(size * 1.3) };
  const who = { color: fg, fontSize: Math.round(size * 0.6), lineHeight: Math.round(size * 0.8) };
  const blocks = captions.blocks();
  const live = captions.liveText;
  const smallest = size <= CAPTION_SIZES[0];
  const largest = size >= CAPTION_SIZES[CAPTION_SIZES.length - 1];

  const keep = async () => {
    setKept('saving');
    const id = await keepCaptions().catch((e) => {
      console.log(`[captions] not kept: ${errorLabel(e)}`);
      return null;
    });
    setKept(id == null ? 'no' : 'yes');
  };

  return (
    <View
      style={[
        st.page,
        { backgroundColor: bg, paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={st.bar}>
        <View style={st.titleRow}>
          <IconButton
            name="chevronLeft"
            color={fg}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            accessibilityLabel="Close captions"
          />
          <AppText variant="label" style={[st.title, { color: fg }]} accessibilityRole="header">
            {playing
              ? subtitlesTitle(source.language, interpretLanguage('en')!)
              : t('Live captions')}
          </AppText>
        </View>
        <View style={st.controls}>
          {playing ? (
            <TextButton
              title={running ? 'Stop' : 'Start'}
              accessibilityLabel={running ? 'Stop subtitles' : 'Start subtitles'}
              onPress={() => (running ? stopSubtitles() : startPlaying())}
            />
          ) : null}
          <TextButton
            title="A−"
            accessibilityLabel="Smaller text"
            disabled={smallest}
            onPress={() => setPrefs({ ...prefs, size: stepSize(size, false) })}
          />
          <TextButton
            title="A+"
            accessibilityLabel="Larger text"
            disabled={largest}
            onPress={() => setPrefs({ ...prefs, size: stepSize(size, true) })}
          />
          <TextButton
            title={prefs.highContrast ? 'Contrast: high' : 'Contrast: normal'}
            accessibilityLabel={
              prefs.highContrast ? t('High contrast, on') : t('High contrast, off')
            }
            onPress={() => setPrefs({ ...prefs, highContrast: !prefs.highContrast })}
          />
        </View>
      </View>
      <ScrollView
        ref={scroll}
        style={st.scroll}
        contentContainerStyle={st.content}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {problem ? (
          <AppText style={words} accessibilityLiveRegion="polite">
            {t(problem)}
          </AppText>
        ) : captions.empty ? (
          <AppText style={[words, st.waiting]}>
            {!playing
              ? t('Listening…')
              : running
                ? t('Waiting for sound…')
                : t('Subtitles are off.')}
          </AppText>
        ) : null}
        {problem && !playing && needsSettings(problem) ? (
          <TextButton
            title="Open settings"
            onPress={() => void Linking.openSettings().catch(() => {})}
          />
        ) : null}
        {blocks.map((b) => (
          <View key={b.key} style={st.block}>
            {b.label ? (
              <AppText style={[who, st.who, { borderColor: fg }]} accessibilityRole="header">
                {b.label}
              </AppText>
            ) : null}
            <AppText style={words} selectable>
              {b.text}
            </AppText>
          </View>
        ))}
        {live ? (
          // The line being said: its words may still change, so screen readers wait for the line.
          <AppText
            style={[words, st.live]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {live}
          </AppText>
        ) : null}
      </ScrollView>
      <View style={st.foot}>
        <AppText variant="caption" style={[st.note, { color: fg }]}>
          {ios
            ? `${t('On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.')} `
            : ''}
          {playing
            ? t(PLAYING_NOTE)
            : offRecord
              ? t('Off the record: shown here only, and can’t be kept.')
              : captionsFooter({ ios, listening: SidekickNative.listenActive(), offRecord })}
        </AppText>
        {canSubtitlePlaying() ? (
          <TextButton
            title={playing ? 'Source: phone audio' : 'Source: microphone'}
            accessibilityLabel={
              playing
                ? 'Showing what the phone plays. Switch to the microphone'
                : 'Showing what the microphone hears. Switch to what the phone plays'
            }
            onPress={() => {
              setProblem(null);
              setSource(
                playing ? { kind: 'mic' } : { kind: 'playing', language: interpretLanguage('en')! },
              );
            }}
          />
        ) : null}
        {!offRecord && !captions.empty ? (
          <TextButton
            title={kept === 'yes' ? 'Kept in Notes' : 'Keep'}
            accessibilityLabel={kept === 'yes' ? 'Kept in Notes' : 'Keep these captions as a note'}
            disabled={kept !== 'no'}
            onPress={() => void keep()}
          />
        ) : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  page: { flex: 1 },
  // The title has its own line and the controls wrap beneath it: at large text sizes on a narrow
  // screen the title was squeezed to nothing and the notes below broke letter by letter.
  bar: { paddingHorizontal: space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  controls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingStart: space.sm,
  },
  title: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: space.lg, gap: space.lg },
  block: { gap: space.xs },
  // Who is talking: its own line above the words, set off by a rule (not by colour alone).
  who: { alignSelf: 'flex-start', borderBottomWidth: 2, paddingBottom: space.xxs },
  waiting: { opacity: 0.7 },
  live: { opacity: 0.8 },
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  note: { flexBasis: '100%' },
});
