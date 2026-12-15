import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { AnswerSource } from '@/engine/answer-source';
import { humanSourceUrl } from '@/web/source-link';
import type { WebSource } from '@/web/lookup';
import { t } from '@/i18n';

import { AppText, space, Tappable } from '@/ui';

import { requestJump } from './fresh-view';
import type { ChatTheme } from './theme';

/** A day word saved with an answer's source ("Today", "Yesterday", a date) in the app's language. */
const shownDay = (day: string) =>
  day === 'Today' ? t('Today') : day === 'Yesterday' ? t('Yesterday') : day;

/** "Sources · 3": the chip's words. */
export const sourcesLabel = (count: number) => t('Sources · {n}', { n: count });

/** A web source's second line: where it is from and when, and its licence. */
export function sourceMeta(s: WebSource): string {
  return [s.ref ? `[${s.ref}]` : '', s.domain || s.name, s.date, s.licence]
    .filter(Boolean)
    .join(' · ');
}

const open = (url: string) => void Linking.openURL(url).catch(() => {});

/** The sites an answer came from, once each in order, with the first page of each to open. */
export function sourceSites(web: WebSource[]): { name: string; url: string | null }[] {
  const out: { name: string; url: string | null }[] = [];
  for (const s of web) {
    const name = s.domain || s.name;
    if (!name || out.some((o) => o.name === name)) continue;
    out.push({ name, url: humanSourceUrl(s.url) });
  }
  return out;
}

/**
 * Where an answer came from, out of the way: a small underlined "Sources · N" text link in the
 * secondary colour that opens the list inline when tapped (as Perplexity, ChatGPT and Gemini do),
 * and beside it the sites by name, each a link to its page, so where the answer came from shows
 * without a tap (a count alone hid that Open Food Facts was missing: Pixel 5, 15 Dec). Web
 * sources link to their page only when that is a page a person can read in a browser
 * (source-link.ts); any other is named with no link.
 * The note from memory an answer was drawn from is the same chip: its words, and for a saved
 * fact a way to the Memory page where it can be changed.
 */
export const SourcesChip = memo(function SourcesChip({
  web = [],
  memory,
  theme,
}: {
  web?: WebSource[];
  memory?: AnswerSource;
  theme: ChatTheme;
}) {
  const [shown, setShown] = useState(false);
  const count = web.length + (memory ? 1 : 0);
  if (!count) return null;
  const sites = sourceSites(web);
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Tappable
          feedback="dim"
          style={styles.link}
          hitSlop={8}
          onPress={() => setShown((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: shown }}
          accessibilityLabel={
            shown
              ? t('{label}. Hide the sources', { label: sourcesLabel(count) })
              : t('{label}. Show the sources', { label: sourcesLabel(count) })
          }
        >
          <AppText variant="caption" style={[styles.linkText, { color: theme.muted }]}>
            {sourcesLabel(count)}
          </AppText>
        </Tappable>
        {sites.map((site) =>
          site.url ? (
            <Tappable
              key={site.name}
              feedback="dim"
              hitSlop={6}
              style={styles.link}
              accessibilityRole="link"
              accessibilityLabel={site.name}
              accessibilityHint={t('Opens in your browser')}
              onPress={() => open(site.url!)}
            >
              <AppText variant="caption" tone="primary">
                {site.name}
              </AppText>
            </Tappable>
          ) : (
            <AppText
              key={site.name}
              variant="caption"
              style={[styles.link, { color: theme.muted }]}
            >
              {site.name}
            </AppText>
          ),
        )}
      </View>
      {shown ? (
        <View style={styles.list}>
          {memory?.chat ? (
            <Tappable
              feedback="dim"
              hitSlop={4}
              style={styles.item}
              onPress={() => requestJump(memory.chat!.momentId)}
              accessibilityRole="link"
              accessibilityLabel={t('From earlier in this chat, {day}: {quote}. Go to it', {
                day: shownDay(memory.chat.day),
                quote: memory.chat.quote,
              })}
            >
              <AppText variant="bodySmall" tone="primary" numberOfLines={3}>
                {`“${memory.chat.quote}” · ${shownDay(memory.chat.day)}`}
              </AppText>
            </Tappable>
          ) : memory ? (
            <View style={styles.item}>
              <AppText variant="bodySmall" style={{ color: theme.text }}>
                {t('From your memory · {label}', { label: t(memory.label) })}
              </AppText>
              <AppText variant="bodySmall" tone="muted" selectable>
                {memory.text}
              </AppText>
              {memory.fact ? (
                <Tappable
                  feedback="dim"
                  style={styles.line}
                  accessibilityRole="link"
                  onPress={() => router.push('/memory?tab=you' as never)}
                >
                  <AppText variant="bodySmall" tone="primary">
                    {t('Open saved facts')}
                  </AppText>
                </Tappable>
              ) : null}
            </View>
          ) : null}
          {web.map((s) => {
            const url = humanSourceUrl(s.url);
            const body = (
              <>
                <AppText variant="bodySmall" tone={url ? 'primary' : undefined} numberOfLines={2}>
                  {s.title}
                </AppText>
                <AppText variant="caption" style={{ color: theme.muted }} numberOfLines={1}>
                  {sourceMeta(s)}
                </AppText>
              </>
            );
            return url ? (
              <Tappable
                key={s.url}
                feedback="dim"
                hitSlop={4}
                style={styles.item}
                accessibilityRole="link"
                accessibilityLabel={`${s.title}, ${sourceMeta(s)}`}
                accessibilityHint={t('Opens in your browser')}
                onPress={() => open(url)}
              >
                {body}
              </Tappable>
            ) : (
              <View key={s.url || s.title} style={styles.item}>
                {body}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm },
  // A quiet text link, not a button: small, secondary colour, underlined.
  link: { alignSelf: 'flex-start', paddingVertical: space.xxs },
  linkText: { textDecorationLine: 'underline' },
  list: { gap: space.sm, paddingTop: space.xs },
  item: { gap: space.xxs },
  line: { alignSelf: 'flex-start', paddingVertical: space.xs },
});
