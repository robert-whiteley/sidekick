import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { Icon } from './Icon';
import type { ChatTheme } from './theme';
import { OnlineBadge } from './WebLookupUi';
import { AppText, IconButton, radius, space, Tappable, useOnScreen } from '@/ui';

/** Top bar: menu (New chat, Memory, Live captions, Off the record), online state, background listening, Settings. */
export function ChatHeader({
  theme,
  offRecord,
  onOffRecord,
  listening,
  onListen,
  webUsed,
  live = false,
  onStopLive,
  onNewChat,
  speakOn,
  speaking = false,
  onSpeaker,
}: {
  theme: ChatTheme;
  offRecord: boolean;
  onOffRecord: (on: boolean) => void;
  listening: boolean;
  onListen: () => void;
  webUsed: boolean;
  /** Live camera memory is running (also with the camera view closed): tap to stop. */
  live?: boolean;
  onStopLive?: () => void;
  /** Clears the screen and starts the model on a fresh chat (memories stay). */
  onNewChat?: () => void;
  /** "Speak answers" (Settings → Listening and voice) is on. */
  speakOn?: boolean;
  /** An answer is being read out now: the button stops it and mutes. */
  speaking?: boolean;
  /** Toggles spoken answers; while one is read out it stops it and turns them off. */
  onSpeaker?: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const item = (label: string, run: () => void) => (
    <Tappable
      key={label}
      hitSlop={0}
      style={styles.item}
      accessibilityRole="menuitem"
      onPress={() => {
        setMenu(false);
        run();
      }}
    >
      <AppText style={{ color: theme.text }}>{label}</AppText>
    </Tappable>
  );
  useOnScreen(
    'banner:off-the-record',
    offRecord &&
      'Banner at the top: "Off the record: this chat won’t be saved · Leave" (tap to leave)',
  );
  return (
    <View style={styles.wrap}>
      <View style={styles.barBox}>
        <View style={styles.bar}>
          <IconButton
            name="menu"
            color={theme.icon}
            onPress={() => setMenu((v) => !v)}
            accessibilityLabel={t('Menu')}
          />
          <OnlineBadge used={webUsed} />
          {live ? (
            <Tappable
              onPress={onStopLive}
              feedback="dim"
              style={[styles.live, { backgroundColor: theme.danger }]}
              accessibilityRole="button"
              accessibilityLabel={t('Live camera on. Tap to stop.')}
            >
              <View style={[styles.dot, { backgroundColor: theme.bg }]} />
              <AppText variant="badge" style={{ color: theme.bg }}>
                Live
              </AppText>
            </Tappable>
          ) : null}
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
            {/* iPhone apps can't listen in the background (ADR 0006): hold the mic instead. */}
            {Platform.OS !== 'ios' && (
              <IconButton
                name="listen"
                size={20}
                color={theme.icon}
                selected={listening}
                role="switch"
                onPress={onListen}
                accessibilityLabel={t('Listen in the background')}
              />
            )}
            <IconButton
              name="settings"
              color={theme.icon}
              onPress={() => router.push('/settings')}
              accessibilityLabel={t('Settings')}
            />
          </View>
        </View>
        {menu ? (
          <View
            testID="header-menu"
            style={[styles.menu, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            {onNewChat ? item('New chat', onNewChat) : null}
            {item('Memory', () => router.push('/memory'))}
            {item('Live captions', () => router.push('/captions'))}
            {item(offRecord ? 'Leave Off the record' : 'Off the record', () =>
              onOffRecord(!offRecord),
            )}
          </View>
        ) : null}
      </View>
      {offRecord ? (
        <Tappable
          hitSlop={0}
          onPress={() => onOffRecord(false)}
          style={[styles.banner, { borderColor: theme.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('Off the record. Tap to leave.')}
        >
          <Icon name="offRecord" size={16} color={theme.faint} />
          <AppText variant="bodySmall" style={[styles.bannerText, { color: theme.faint }]}>
            Off the record: this chat won&apos;t be saved · Leave
          </AppText>
        </Tappable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 2 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.xs,
  },
  right: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center' },
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderRadius: radius.md,
    paddingHorizontal: space.sm,
    paddingVertical: space.xxs,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  // The bar's own height, which grows with the text size (a fixed offset hid the first items).
  barBox: { position: 'relative' },
  menu: {
    position: 'absolute',
    top: '100%',
    left: 12,
    maxWidth: '90%',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: space.xs,
    minWidth: 200,
    elevation: 4,
  },
  item: { paddingHorizontal: space.lg, paddingVertical: space.md },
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
