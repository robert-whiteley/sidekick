import { router, Stack } from 'expo-router';
import { type ElementRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';

import { handOffPage } from '@/engine/browser-handoff';
import { t, useLanguage } from '@/i18n';
import {
  AppText,
  Button,
  IconButton,
  makeStyles,
  space,
  TextField,
  TOUCH,
  useColors,
  useInsets,
  useOnScreen,
} from '@/ui';
import {
  BROWSER_LIMITS,
  browsable,
  browserHint,
  canAskAbout,
  captureScript,
  dockMode,
  openedAResult,
  pageClass,
  SETTLE_MS,
  pageFromBrowser,
  parseCapture,
  questionForPage,
  startAddress,
} from '@/web/browser-logic';
import { siteOf } from '@/web/page-logic';

type Problem = 'results' | 'empty' | 'unread' | 'address' | null;

/**
 * The in-app browser: the person searches and browses a page of their own choosing. Sidekick reads
 * a page they open from the results by itself when a chat question is waiting (no button: opening
 * it was their choice, docs/decisions/0018), or any other page when the button under it is tapped;
 * then only that page's text, on the phone. A results page is never read.
 * The view keeps nothing (a private session: no cookies or cache kept, none shared with the other
 * features), loads web addresses only, opens no pop-ups and has no way into the app but the one
 * reply to a tap (browser-logic.ts captureScript, checked by a one-time code).
 */
export function BrowserScreen({
  url,
  query,
  question,
}: {
  url?: string;
  query?: string;
  question?: string;
}) {
  useLanguage();
  const c = useColors();
  const s = useStyles();
  const inset = useInsets();
  const [start] = useState(() => startAddress(url, query));
  const web = useRef<ElementRef<typeof WebView>>(null);
  const [now, setNow] = useState<string>(start ?? '');
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  const [loading, setLoading] = useState(true);
  const [typed, setTyped] = useState(question ?? '');
  const [busy, setBusy] = useState(false);
  const [readState, setReadState] = useState<Problem>(null);
  /** A page opened from the results is being read by itself for the chat's question. */
  const [autoReading, setAutoReading] = useState(false);
  const waiting = useRef<{ nonce: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const canGoBack = useRef(false);
  useEffect(() => {
    canGoBack.current = canBack;
  }, [canBack]);

  const fromResults = useRef(false);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The window is still on the search it opened: no result has been followed from it. */
  const [onSearch, setOnSearch] = useState(() => pageClass(start ?? '') === 'results');
  const askRef = useRef<() => void>(() => {});
  const onNav = useCallback(
    (n: WebViewNavigation) => {
      // A result the person opened from the results page is read once it has loaded (a question
      // from the chat goes with it). The results page itself is never read.
      const cls = pageClass(n.url);
      const waitingQuestion = !!question?.trim();
      // A check keeps what was there before it; a result, or the redirect to one, leaves the search.
      if (cls === 'results') setOnSearch(true);
      else if (cls !== 'check' && browsable(n.url)) setOnSearch(false);
      if (cls === 'results' || cls === 'none') {
        fromResults.current = fromResults.current || cls === 'results';
        setAutoReading(false);
      } else if (openedAResult(fromResults.current, n.url) && waitingQuestion) {
        // Shown as being read from the moment it starts loading: no button to tap meanwhile.
        setAutoReading(true);
        if (!n.loading) {
          fromResults.current = false;
          if (autoTimer.current) clearTimeout(autoTimer.current);
          autoTimer.current = setTimeout(() => askRef.current(), SETTLE_MS);
        }
      }
      setNow(n.url);
      setCanBack(n.canGoBack);
      setCanForward(n.canGoForward);
      setLoading(n.loading);
      setReadState(null);
    },
    [question],
  );

  // Android's back key goes back in the pages first, then leaves.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current) return false;
      web.current?.goBack();
      return true;
    });
    return () => sub.remove();
  }, []);

  // Leaving: nothing of the browsing is kept.
  useEffect(
    () => () => {
      if (waiting.current) clearTimeout(waiting.current.timer);
      if (autoTimer.current) clearTimeout(autoTimer.current);
      try {
        web.current?.clearCache?.(true);
        web.current?.clearHistory?.();
      } catch {
        // The view is gone already.
      }
    },
    [],
  );

  const ask = () => {
    if (busy || !canAskAbout(now)) return;
    const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    setBusy(true);
    setReadState(null);
    const timer = setTimeout(() => {
      waiting.current = null;
      setBusy(false);
      setAutoReading(false);
      setReadState('unread');
    }, BROWSER_LIMITS.timeoutMs);
    waiting.current = { nonce, timer };
    web.current?.injectJavaScript(captureScript(nonce));
  };

  useEffect(() => {
    askRef.current = ask;
  });

  const onMessage = (e: WebViewMessageEvent) => {
    const w = waiting.current;
    if (!w) return;
    const cap = parseCapture(e.nativeEvent.data, w.nonce);
    if (!cap) return;
    clearTimeout(w.timer);
    waiting.current = null;
    setBusy(false);
    const r = pageFromBrowser(cap);
    if (!r.ok) {
      // Not readable by itself: the button is back, with what went wrong.
      setAutoReading(false);
      setReadState(r.reason);
      return;
    }
    handOffPage({
      url: r.page.url,
      title: r.page.title,
      text: r.page.text,
      question: questionForPage(typed, question),
    });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const message =
    readState === 'empty'
      ? t('There is nothing to read on this page. Open another page.')
      : readState === 'unread'
        ? t('I could not read this page. Try again, or open another.')
        : readState === 'results' || readState === 'address'
          ? t('Tap a result and I will read it for you.')
          : null;
  useOnScreen('status:browser-read', message);

  if (!start) {
    return (
      <View style={s.screen}>
        <Stack.Screen options={{ title: t('Search the web') }} />
        <AppText variant="body" tone="muted" style={s.pad}>
          {t('There is nothing to open.')}
        </AppText>
      </View>
    );
  }

  const hint = browserHint(now);
  const mode = dockMode({ url: now, autoReading });
  const can = mode === 'ask';
  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title: t('Search the web') }} />
      <View style={s.bar}>
        <IconButton
          name="chevronLeft"
          accessibilityLabel="Back"
          onPress={() => web.current?.goBack()}
          disabled={!canBack}
        />
        <IconButton
          name="chevron"
          accessibilityLabel="Forward"
          onPress={() => web.current?.goForward()}
          disabled={!canForward}
        />
        <AppText variant="bodySmall" tone="muted" numberOfLines={1} style={s.site}>
          {siteOf(now)}
        </AppText>
        {loading ? <ActivityIndicator color={c.primary} accessibilityLabel={t('Loading')} /> : null}
        <IconButton
          name="retry"
          accessibilityLabel="Reload"
          onPress={() => web.current?.reload()}
        />
        <IconButton
          name="link"
          accessibilityLabel="Open in your browser"
          onPress={() => void Linking.openURL(now || start).catch(() => {})}
        />
      </View>
      <WebView
        ref={web}
        style={s.web}
        source={{ uri: start }}
        incognito
        sharedCookiesEnabled={false}
        thirdPartyCookiesEnabled={false}
        cacheEnabled={false}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        geolocationEnabled={false}
        javaScriptCanOpenWindowsAutomatically={false}
        setSupportMultipleWindows={false}
        mediaPlaybackRequiresUserAction
        allowsLinkPreview={false}
        originWhitelist={['https://*', 'http://*']}
        onShouldStartLoadWithRequest={(r) => browsable(r.url) || r.url === 'about:blank'}
        onNavigationStateChange={onNav}
        onMessage={onMessage}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
      />
      <View style={[s.dock, { paddingBottom: space.md + inset.bottom }]}>
        {mode === 'reading' ? (
          <View style={s.reading} accessibilityLiveRegion="polite">
            <ActivityIndicator color={c.primary} />
            <AppText variant="bodySmall" tone="muted" style={s.site}>
              {t('Reading this page for your question…')}
            </AppText>
          </View>
        ) : can ? (
          <>
            <TextField
              value={typed}
              onChangeText={setTyped}
              placeholder={t('Your question about this page')}
              accessibilityLabel={t('Your question about this page')}
              maxLines={4}
              multiline
              maxLength={BROWSER_LIMITS.maxQuestionChars}
            />
            <Button
              title="Ask Sidekick about this page"
              variant="filled"
              block
              busy={busy}
              onPress={ask}
            />
            <AppText variant="caption" tone="muted">
              {t('Sidekick reads a page only when you tap this, on your phone.')}
            </AppText>
          </>
        ) : (
          <AppText variant="bodySmall" tone="muted" accessibilityRole="text">
            {hint !== 'check'
              ? t('Tap a result and I will read it for you.')
              : onSearch
                ? t(
                    'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.',
                  )
                : t('This page asks for a check. Go back and open another result.')}
          </AppText>
        )}
        {message && can ? (
          <AppText variant="bodySmall" tone="danger" accessibilityLiveRegion="polite">
            {message}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.bg },
  pad: { padding: space.lg },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    minHeight: TOUCH,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
  },
  site: { flex: 1 },
  reading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TOUCH },
  web: { flex: 1, backgroundColor: c.bg },
  dock: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    backgroundColor: c.bg,
  },
}));
