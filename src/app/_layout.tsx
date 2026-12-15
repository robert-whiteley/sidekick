import {
  DarkTheme,
  DefaultTheme,
  type Href,
  Stack,
  ThemeProvider,
  usePathname,
  useRouter,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, Settings, StyleSheet, View } from 'react-native';

import { t, useLanguage } from '@/i18n';
import { errorLabel } from '@/engine/log';
import { screenWhere, startShownWatch } from '@/engine/shown-watch';
import { onScreen } from '@/ui/on-screen';
import { logClock, startTimes } from '@/engine/start-times';
import { chatBridge } from '@/features/ask/chat-bridge';
import { AppLockGate } from '@/features/lock/AppLockGate';
import { startScreenService } from '@/engine/screen-service';
import { DeleteConfirmHost } from '@/features/settings/DeleteConfirmHost';
import { AppText, Button, type Colors, DialogHost, space, useColors, useScheme } from '@/ui';

/** Headers and screen backgrounds from the app tokens, light or dark with the phone. */
function navTheme(dark: boolean, c: Colors) {
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: c.primary,
      background: c.bg,
      card: c.bg,
      text: c.text,
      border: c.border,
      notification: c.danger,
    },
  };
}

/**
 * Development builds on the iOS Simulator: `simctl launch ... -benchRun run=flows` opens the speed
 * test with that request (scripts/ios-sim.sh). A sidekick:// link would stop at iOS's "Open in
 * Sidekick?" question, which nothing can answer on a test runner. Only whoever starts the app
 * can pass a launch argument, and the speed test still needs its `bench-links` file.
 */
function useBenchLaunch() {
  const router = useRouter();
  useEffect(() => {
    if (!__DEV__ || Platform.OS !== 'ios') return;
    const q: unknown = Settings.get('benchRun');
    if (typeof q !== 'string' || !q) return;
    const t = setTimeout(() => router.push(`/bench?${q}&t=${Date.now()}` as Href), 1000);
    return () => clearTimeout(t);
  }, [router]);
}

/** What the app shows is recorded for the model (shown-watch.ts), with the screen the user is on. */
function useShownWatch() {
  const path = usePathname();
  useEffect(() => startShownWatch(), []);
  // "Read the screen text": keeps the service's copy of the choices current (only where it is built in).
  useEffect(() => startScreenService(), []);
  useEffect(() => {
    chatBridge.setScreen(screenWhere(path));
    onScreen.setPath(path);
  }, [path]);
}

function HeaderTitle({ title }: { title: string }) {
  return (
    <AppText
      variant="titleSmall"
      numberOfLines={1}
      maxFontSizeMultiplier={1.3}
      accessibilityRole="header"
    >
      {title}
    </AppText>
  );
}

export default function RootLayout() {
  if (startTimes.at('root layout') === null) logClock();
  startTimes.mark('root layout');
  useBenchLaunch();
  useLanguage();
  useShownWatch();
  const dark = useScheme() === 'dark';
  const c = useColors();
  return (
    <ThemeProvider value={navTheme(dark, c)}>
      {/* Every screen: icons readable on the app's own light or dark background. */}
      <StatusBar style={dark ? 'light' : 'dark'} />
      <AppLockGate>
        <Stack
          screenOptions={{
            // One look on Android and iOS: centred title, no shadow, back arrow without a label.
            headerTitleAlign: 'center',
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
            headerTintColor: c.primary,
            headerTitleStyle: { color: c.text },
            // The title bar grows with the text size only up to 130%: "Backup and restore" was cut
            // to "Backup and rest…" at 200%; the page below scales as the user chose.
            headerTitle: (p) => <HeaderTitle title={p.children} />,
            contentStyle: { backgroundColor: c.bg },
          }}
        >
          {/* One home screen (one camera): links from the tile, widget and assistant reuse it. */}
          <Stack.Screen
            name="index"
            options={{ headerShown: false }}
            dangerouslySingular={() => 'home'}
          />
          <Stack.Screen name="settings/index" options={{ title: t('Settings') }} />
          <Stack.Screen name="memory/index" options={{ title: t('Memory') }} />
          <Stack.Screen name="bench" options={{ title: t('Speed test') }} />
          <Stack.Screen name="person/[id]" options={{ title: t('Person') }} />
          <Stack.Screen name="note/[id]" options={{ title: t('Conversation notes') }} />
          <Stack.Screen name="notes/[id]" options={{ title: t('Note') }} />
          {/* Slides up over the chat; closing it returns to the chat. */}
          <Stack.Screen
            name="browser"
            options={{ title: t('Search the web'), presentation: 'modal' }}
          />
        </Stack>
        <DialogHost />
        <DeleteConfirmHost />
      </AppLockGate>
    </ThemeProvider>
  );
}

/**
 * A screen that failed to draw: a plain message and Try again, instead of a blank or red screen.
 * The cause goes only to the phone's own log.
 */
export function ErrorBoundary(props: { error: Error; retry: () => Promise<void> }) {
  const c = useColors();
  useEffect(() => {
    console.log(`[screen] failed to draw: ${errorLabel(props.error)}`);
  }, [props.error]);
  return (
    <View style={[boundary.page, { backgroundColor: c.bg }]}>
      <AppText variant="title">{t('Something went wrong')}</AppText>
      <AppText>{t('Sidekick hit a problem on this screen. Nothing you saved is lost.')}</AppText>
      <Button title={t('Try again')} variant="filled" onPress={() => void props.retry()} />
    </View>
  );
}

const boundary = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', gap: space.md, padding: space.lg },
});
