import { setOnlineLookup } from '@/features/ask/go-offline';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { getSettings, onSettingsChange, updateSettings } from '@/engine/settings';
import { normaliseSearxUrl } from '@/web/lookup-logic';
import { MAX_FEEDS, normaliseFeedUrl } from '@/web/news-logic';
import { st } from './registry-text';
import { Button, ChoiceRow, Row, Section, styles } from './ui';
import { ENGINE_NAMES, SEARCH_ENGINES, type SearchEngine } from '@/web/search-engine';
import { AppText, TextField, useSaveOnBlur } from '@/ui';

/** Online lookup: off by default; what is sent and to whom is spelled out here and in PRIVACY.md. */
export function OnlineSection() {
  const [s, setS] = useState(getSettings());
  useEffect(() => onSettingsChange(setS), []);
  const [url, setUrl] = useState(s.searxngUrl);
  const bad = url.trim() !== '' && normaliseSearxUrl(url) === null;
  const [feed, setFeed] = useState('');
  const feedUrl = normaliseFeedUrl(feed);
  const feedBad = feed.trim() !== '' && feedUrl === null;
  const full = s.newsFeeds.length >= MAX_FEEDS;

  const addFeed = () => {
    if (!feedUrl || full) return;
    if (!s.newsFeeds.includes(feedUrl)) updateSettings({ newsFeeds: [...s.newsFeeds, feedUrl] });
    setFeed('');
  };

  // Kept when the field is left or the keyboard closes, not only on Enter.
  const saveUrl = useSaveOnBlur(() =>
    updateSettings({ searxngUrl: normaliseSearxUrl(url) === null ? '' : url.trim() }),
  );
  const saveFeed = useSaveOnBlur(addFeed);

  return (
    <Section title="Online lookup">
      <Row {...st('online_lookup')} value={s.webLookup} onChange={(v) => setOnlineLookup(v)} />
      <ChoiceRow<SearchEngine>
        {...st('search_engine')}
        options={SEARCH_ENGINES.map((e) => ({ value: e, label: ENGINE_NAMES[e] }))}
        value={s.searchEngine}
        recommended="google"
        onChange={(v) => v && updateSettings({ searchEngine: v })}
      />
      {s.webLookup ? (
        <>
          <TextField
            label={st('searxng_server').label}
            value={url}
            onChangeText={setUrl}
            {...saveUrl}
            placeholder="https://searx.example.org"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="SearXNG server address"
          />
          {bad ? (
            <AppText variant="bodySmall" tone="muted">
              Needs a full https:// address; not used.
            </AppText>
          ) : null}

          <AppText>{st('news_feeds').label}</AppText>
          {s.newsFeeds.map((f) => (
            <View key={f} style={styles.row}>
              <AppText variant="bodySmall" tone="muted" style={styles.flex} numberOfLines={1}>
                {f}
              </AppText>
              <Button
                title="Remove"
                danger
                onPress={() => updateSettings({ newsFeeds: s.newsFeeds.filter((x) => x !== f) })}
              />
            </View>
          ))}
          {full ? (
            <AppText variant="bodySmall" tone="muted">
              Up to {MAX_FEEDS} feeds.
            </AppText>
          ) : (
            <>
              <TextField
                value={feed}
                onChangeText={setFeed}
                {...saveFeed}
                placeholder="https://example.org/feed.xml"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                accessibilityLabel="News feed address"
              />
              {feedBad ? (
                <AppText variant="bodySmall" tone="muted">
                  Needs a full https:// address.
                </AppText>
              ) : feedUrl ? (
                <Button title="Add feed" onPress={addFeed} />
              ) : null}
            </>
          )}
          {/* Attribution the sources' licences ask for: kept here. */}
          <AppText variant="bodySmall" tone="muted">
            Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the
            publisher.
          </AppText>
        </>
      ) : null}
    </Section>
  );
}
