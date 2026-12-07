// ui-exception-file: the chat search field is the chat composer's rounded one-off field, not a form field
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { dayLabel } from '@/features/memory/timeline-logic';
import { AppText, radius, space, Tappable } from '@/ui';

import { searchChatHistory } from './chat-history';
import { type ChatHit, snippetAround } from './fresh-view';
import type { ChatTheme } from './theme';

/**
 * Search the whole chat by words: results newest first, each with its day and the words that
 * matched; a tap opens that place in the chat (onOpen). Typing searches after a short pause.
 * Plain quiet text, no chips.
 */
export function HistorySearch({
  theme,
  onOpen,
  onClose,
}: {
  theme: ChatTheme;
  onOpen: (momentId: number) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [hits, setHits] = useState<ChatHit[] | null>(null);
  const run = useRef(0);
  useEffect(() => {
    const q = text.trim();
    const mine = ++run.current;
    if (q.length < 2) return;
    const timer = setTimeout(() => {
      searchChatHistory(q)
        .then((h) => mine === run.current && setHits(h))
        .catch(() => mine === run.current && setHits([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [text]);
  // Under two letters nothing is searched (and nothing is listed).
  const shown = text.trim().length < 2 ? null : hits;
  const words = text.trim().split(/\s+/).filter(Boolean);
  return (
    <View style={[styles.panel, { backgroundColor: theme.bg }]} testID="chat-search">
      <View style={styles.bar}>
        <TextInput
          autoFocus
          value={text}
          onChangeText={setText}
          placeholder="Search this chat"
          placeholderTextColor={theme.faint}
          style={[styles.input, { color: theme.text, backgroundColor: theme.field }]}
          returnKeyType="search"
          accessibilityLabel="Search this chat"
        />
        <Tappable
          feedback="dim"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close search"
          style={styles.close}
        >
          <AppText variant="bodySmall" style={{ color: theme.faint }}>
            Close
          </AppText>
        </Tappable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
        {shown?.length === 0 ? (
          <AppText variant="bodySmall" style={{ color: theme.faint }}>
            Nothing found.
          </AppText>
        ) : null}
        {shown?.map((h) => (
          <Tappable
            key={h.momentId}
            feedback="dim"
            onPress={() => onOpen(h.momentId)}
            accessibilityRole="link"
            accessibilityLabel={`${dayLabel(h.at)}: ${h.answer.slice(0, 80)}. Go to it`}
            style={styles.hit}
          >
            <AppText variant="bodySmall" style={{ color: theme.faint }}>
              {dayLabel(h.at)}
            </AppText>
            <AppText variant="bodySmall" style={{ color: theme.text }} numberOfLines={1}>
              {h.question}
            </AppText>
            <AppText variant="bodySmall" style={{ color: theme.faint }} numberOfLines={2}>
              {snippetAround(h.answer, words)}
            </AppText>
          </Tappable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { ...StyleSheet.absoluteFill, zIndex: 5 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  input: {
    flex: 1,
    borderRadius: radius.full,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  close: { paddingHorizontal: space.sm, paddingVertical: space.sm },
  list: { paddingHorizontal: space.lg, paddingBottom: space.xl, gap: space.xs },
  hit: { paddingVertical: space.sm, gap: space.xs },
});
