import { useNetworkState } from 'expo-network';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet } from 'react-native';

import { getSettings, onSettingsChange } from '@/engine/settings';
import { setOnlineLookup } from './go-offline';
import { browserSearchQuery } from '@/web/lookup';
import { searchUrl, type SearchEngine } from '@/web/search-engine';
import { AppText, makeStyles, radius, space, Tappable, TOUCH } from '@/ui';

/**
 * Online/Offline button: tap to turn online lookup on or off (off by default). Shows "Offline"
 * whenever the phone has no internet (airplane mode, no signal), whatever the setting.
 */
export function onlineLabel(enabled: boolean, connected: boolean): 'Online' | 'Offline' {
  return enabled && connected ? 'Online' : 'Offline';
}

export function OnlineBadge({ used }: { used: boolean }) {
  const [enabled, setEnabled] = useState(getSettings().webLookup);
  useEffect(() => onSettingsChange((s) => setEnabled(s.webLookup)), []);
  const net = useNetworkState();
  const connected = net.isConnected !== false && net.isInternetReachable !== false;
  const label = onlineLabel(enabled, connected);
  const online = label === 'Online';
  const st = useStyles();
  return (
    <Tappable
      feedback="dim"
      onPress={() => setOnlineLookup(!enabled)}
      hitSlop={0}
      style={[st.badge, online && st.on, online && used && st.used]}
      accessibilityRole="switch"
      accessibilityState={{ checked: enabled }}
      accessibilityLabel={
        online
          ? 'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.'
          : enabled
            ? 'Offline: no internet. Answers come only from this phone.'
            : 'Offline: answers come only from this phone. Tap to allow online lookup.'
      }
    >
      <AppText variant="label" style={[st.badgeText, online && st.onText]}>
        {!online && enabled ? 'Offline · no internet' : label}
      </AppText>
    </Tappable>
  );
}

/**
 * Full web results for free: opens the phone's browser with search words for the question
 * (nothing is sent until the user taps). Uses the lookup's words if one ran; otherwise they are
 * worked out on tap (Gemma, ≤1.5 s, else the rules), so the answer is never delayed. Known names
 * are taken out either way. No free, key-less web search API exists for apps (see ADR 6).
 */
export function WebSearchLink({
  question,
  query,
  getQuery = browserSearchQuery,
  open = (url: string) => Linking.openURL(url),
  engine,
}: {
  question: string;
  query?: string;
  getQuery?: (question: string) => Promise<string>;
  open?: (url: string) => Promise<unknown>;
  /** The engine to open; the Settings choice when not given. */
  engine?: SearchEngine;
}) {
  const [opening, setOpening] = useState(false);
  if (!question.trim()) return null;
  const onPress = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const q = (query?.trim() || (await getQuery(question).catch(() => ''))).trim();
      if (q) await open(searchUrl(engine ?? getSettings().searchEngine, q)).catch(() => {});
    } finally {
      setOpening(false);
    }
  };
  return (
    <Tappable
      feedback="dim"
      style={styles.link}
      accessibilityRole="link"
      onPress={() => void onPress()}
    >
      <AppText variant="bodySmall" tone="primary">
        {opening ? 'Opening the browser…' : 'Search the web in your browser'}
      </AppText>
    </Tappable>
  );
}

const useStyles = makeStyles((c) => ({
  // A pill as tall as the header's other buttons (48 dp touch target), the word inside.
  badge: {
    minHeight: TOUCH,
    minWidth: 104,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    backgroundColor: c.surfaceHigh,
  },
  on: { backgroundColor: c.primary },
  badgeText: { color: c.muted },
  onText: { color: c.onPrimary },
  used: { borderWidth: 2, borderColor: c.primaryContainer },
}));

const styles = StyleSheet.create({
  link: { alignSelf: 'flex-start', paddingVertical: space.xs },
});
