import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { Icon } from './Icon';
import { TaskRing } from './TaskRing';
import type { ChatTheme } from './theme';
import { OnlineBadge } from './WebLookupUi';
import {
  AppText,
  IconButton,
  ListRow,
  radius,
  Sheet,
  TOUCH,
  space,
  SwitchRow,
  Tappable,
  useOnScreen,
} from '@/ui';
import { contextLabel } from './context-logic';

/**
 * Top bar: Off the record and the Online pill on the left; then the
 * continuous modes: spoken answers, live video, the ear (Listen: background wake word and notes),
 * Tasks and More (Memory, Live captions, Settings, About). Voice chat (talk back and forth) and the one-off camera and mic are in the
 * composer at the bottom.
 */
export function ChatHeader({
  theme,
  offRecord,
  onOffRecord,
  listening,
  onListen,
  onQuickContext,
  webUsed,
  live = false,
  onToggleLive,
  speakOn,
  speaking = false,
  onSpeaker,
  tasks = 0,
  tasksProgress = 0,
}: {
  theme: ChatTheme;
  offRecord: boolean;
  onOffRecord: (on: boolean) => void;
  /** Hearing (Listen) is on. */
  listening: boolean;
  onListen: () => void;
  /** Long press on Context: everything off, or the last combination back. */
  onQuickContext?: () => void;
  webUsed: boolean;
  /** Live camera memory is running (also with the camera view closed): tap to stop. */
  live?: boolean;
  /** Seeing: starts or stops live camera memory (continuous video). */
  onToggleLive?: () => void;
  /** "Speak answers" (Settings → Listening and voice) is on. */
  speakOn?: boolean;
  /** An answer is being read out now: the button stops it and mutes. */
  speaking?: boolean;
  /** Toggles spoken answers; while one is read out it stops it and turns them off. */
  onSpeaker?: () => void;
  /** Tasks running or waiting for a look (the Tasks button's count; 0: no dot). */
  tasks?: number;
  /** How far the open tasks are, 0 to 1 (the ring around the Tasks button). */
  tasksProgress?: number;
}) {
  const [more, setMore] = useState(false);
  const [context, setContext] = useState(false);
  // iPhone apps can't listen in the background (ADR 0006): there, Context is seeing only.
  const hearingOk = Platform.OS !== 'ios';
  const go = (run: () => void) => () => {
    setMore(false);
    run();
  };
  useOnScreen(
    'sheet:more',
    more && 'More sheet open: Memory, Live captions, Settings, About (tap outside to close)',
  );
  useOnScreen(
    'banner:off-the-record',
    offRecord &&
      'Banner at the top: "Off the record: not saved, and gone when you leave." The Off the record button in the bar leaves it.',
  );
  return (
    <View
      style={[
        styles.wrap,
        styles.solid,
        {
          backgroundColor: theme.bg,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.border,
        },
      ]}
    >
      <View style={styles.barBox}>
        <View style={styles.bar}>
          {/* A rounded square, not a circle: it is a mode of the chat, not an action. */}
          <Tappable
            feedback="dim"
            hitSlop={0}
            onPress={() => onOffRecord(!offRecord)}
            style={[
              styles.offRecord,
              { backgroundColor: offRecord ? theme.accent : 'transparent' },
            ]}
            accessibilityRole="switch"
            accessibilityState={{ checked: offRecord }}
            accessibilityLabel={t('Off the record')}
            accessibilityHint={t('Nothing in this chat is saved while it is on')}
          >
            <Icon name="offRecord" size={22} color={offRecord ? theme.bg : theme.icon} />
          </Tappable>
          {/* Right of Off the record: a pill as tall as the buttons, never a circle. */}
          <OnlineBadge used={webUsed} />
          <View style={styles.right}>
            {onSpeaker ? (
              <IconButton
                name={speakOn ? 'readAloud' : 'mute'}
                size={20}
                color={speaking ? theme.danger : theme.icon}
                selected={!!speakOn}
                role="switch"
                onPress={onSpeaker}
                accessibilityLabel={
                  speaking
                    ? t('Stop speaking and mute answers')
                    : speakOn
                      ? t('Spoken answers on. Tap to mute.')
                      : t('Spoken answers off. Tap to turn on.')
                }
              />
            ) : null}
            {/* Context: Sidekick's hearing and seeing in the background, one button (a sheet with
                two switches). One-off camera and mic, and voice chat, are at the bottom. */}
            <View>
              <IconButton
                name="context"
                size={20}
                color={theme.icon}
                selected={listening || live}
                onPress={() => setContext(true)}
                onLongPress={onQuickContext}
                accessibilityLabel={contextLabel({ hearing: listening, seeing: live }, hearingOk)}
              />
              {listening || live ? (
                <View style={styles.senses} pointerEvents="none">
                  {listening ? <Icon name="listen" size={11} color={theme.text} /> : null}
                  {live ? <Icon name="camera" size={11} color={theme.text} /> : null}
                </View>
              ) : null}
            </View>
            <View>
              <IconButton
                name="clock"
                size={20}
                color={theme.icon}
                onPress={() => router.push('/tasks')}
                accessibilityLabel={tasks > 0 ? t('Tasks, {n} open', { n: tasks }) : t('Tasks')}
              />
              {tasks > 0 ? (
                <>
                  <View style={styles.ring} pointerEvents="none">
                    <TaskRing
                      fraction={tasksProgress}
                      size={36}
                      color={theme.icon}
                      track={theme.border}
                    />
                  </View>
                  <View
                    pointerEvents="none"
                    style={[styles.taskBadge, { backgroundColor: theme.danger }]}
                  >
                    <AppText variant="badge" style={{ color: theme.bg }}>
                      {tasks > 9 ? '9+' : String(tasks)}
                    </AppText>
                  </View>
                </>
              ) : null}
            </View>
            <IconButton
              name="more"
              color={theme.icon}
              onPress={() => setMore(true)}
              accessibilityLabel={t('More')}
            />
          </View>
        </View>
      </View>
      <Sheet
        visible={more}
        title={t('More')}
        onClose={() => setMore(false)}
        summary="Memory, Live captions, Settings, About"
      >
        <ListRow
          icon="history"
          title={t('Memory')}
          supporting={t('What Sidekick remembers: you, people, notes, timeline.')}
          navigates
          onPress={go(() => router.push('/memory'))}
        />
        <ListRow
          icon="chat"
          title={t('Live captions')}
          supporting={t(
            'Subtitles of speech or phone sound on screen, right now. Not saved like Context.',
          )}
          navigates
          onPress={go(() => router.push('/captions'))}
        />
        <ListRow
          icon="settings"
          title={t('Settings')}
          navigates
          onPress={go(() => router.push('/settings'))}
        />
        <ListRow
          icon="info"
          title={t('About')}
          navigates
          onPress={go(() => router.push('/about'))}
        />
      </Sheet>
      <Sheet
        visible={context}
        title={t('Context')}
        onClose={() => setContext(false)}
        summary="Hearing and Seeing switches"
      >
        <AppText variant="bodySmall" tone="muted">
          {t('Context is how Sidekick understands what is going on around you.')}
        </AppText>
        {hearingOk ? (
          <SwitchRow
            title={t('Hearing')}
            supporting={t('Listens for your wake word and remembers what is said around you.')}
            value={listening}
            onChange={onListen}
          />
        ) : null}
        {onToggleLive ? (
          <SwitchRow
            title={t('Seeing')}
            supporting={t('Looks through the camera and remembers what it sees.')}
            value={live}
            onChange={onToggleLive}
          />
        ) : null}
        <AppText variant="caption" tone="muted" style={styles.privacy}>
          {t('All of it stays on this phone. Nothing is uploaded.')}
        </AppText>
      </Sheet>
      {offRecord ? (
        // Describes the mode only: the one way out is the Off the record button in the bar.
        <View
          style={[styles.banner, { borderColor: theme.border }]}
          accessible
          accessibilityRole="text"
          accessibilityLabel={t('Off the record. Nothing here is saved.')}
        >
          <Icon name="offRecord" size={16} color={theme.accent} />
          <AppText variant="bodySmall" style={[styles.bannerText, { color: theme.accent }]}>
            {t('Off the record: not saved, and gone when you leave')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 2 },
  solid: { paddingVertical: space.sm },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
  right: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center' },
  senses: {
    position: 'absolute',
    right: 2,
    bottom: 4,
    flexDirection: 'row',
    gap: 1,
  },
  privacy: { paddingVertical: space.md },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskBadge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The bar's own height, which grows with the text size (a fixed offset hid the first items).
  barBox: { position: 'relative' },
  offRecord: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 40,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
  },
  // Wraps to a second line at large text sizes instead of running off the screen.
  bannerText: { flexShrink: 1, textAlign: 'center' },
});
