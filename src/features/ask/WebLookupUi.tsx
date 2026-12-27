import { useNetworkState } from 'expo-network';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { mayGoOut } from '@/engine/outward-gate';
import { mayAsk } from '@/engine/query-check';
import { getSettings, onSettingsChange } from '@/engine/settings';
import { setOnlineLookup } from './go-offline';
import { browserSearchQuery } from '@/web/lookup';
import { searchUrl } from '@/web/search-engine';
import { t } from '@/i18n';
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
          ? t('Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.')
          : enabled
            ? t('Offline: no internet. Answers come only from this phone.')
            : t('Offline: answers come only from this phone. Tap to allow online lookup.')
      }
    >
      <AppText variant="label" style={[st.badgeText, online && st.onText]}>
        {!online && enabled ? t('Offline · no internet') : online ? t('Online') : t('Offline')}
      </AppText>
    </Tappable>
  );
}

/**
 * The in-app browser on the search for [query], with the question asked in the chat. No [query]:
 * the words are worked out from the question first (browserSearchQuery: known names taken out).
 * Opened by itself when an answer needs the web (docs/decisions/0018) or when the person asked
 * for a search; the browser makes the request, as any browser, and the results page is never read.
 */
export async function openSearchWindow(query: string, question: string): Promise<unknown> {
  // Never for a declined request, whoever offered the search (engine/outward-gate.ts).
  if (!mayGoOut(question, query)) return;
  const q = query.trim() || (await browserSearchQuery(question).catch(() => '')).trim();
  if (!q || !(await mayAsk(q, question))) return;
  return router.push({ pathname: '/browser', params: { url: searchUrl(q), question } });
}

/**
 * "Search the web": opens the in-app browser on the search for the question's words, where the
 * person browses and can ask Sidekick about a page they open (features/browser). Nothing is
 * requested until it opens, and then by the browser, as in any browser. Uses the lookup's words
 * if one ran; otherwise they are worked out on tap (Gemma, ≤1.5 s, else the rules), so the
 * answer is never delayed. Known names are taken out either way. The app never searches or loads a page the person
 * cannot see (docs/decisions/0016).
 */
export function WebSearchLink({
  question,
  query,
  getQuery = browserSearchQuery,
  open = (url: string, asked: string) =>
    Promise.resolve(router.push({ pathname: '/browser', params: { url, question: asked } })),
}: {
  question: string;
  query?: string;
  getQuery?: (question: string) => Promise<string>;
  open?: (url: string, question: string) => Promise<unknown>;
}) {
  const [opening, setOpening] = useState(false);
  if (!question.trim() || !mayGoOut(question, query)) return null;
  const onPress = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const q = (query?.trim() || (await getQuery(question).catch(() => ''))).trim();
      if (q && (await mayAsk(q, question))) await open(searchUrl(q), question).catch(() => {});
    } finally {
      setOpening(false);
    }
  };
  return (
    <View style={styles.link}>
      <Tappable feedback="dim" target accessibilityRole="link" onPress={() => void onPress()}>
        <AppText variant="bodySmall" tone="primary">
          {opening ? t('Opening the browser…') : t('Search the web')}
        </AppText>
      </Tappable>
    </View>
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
