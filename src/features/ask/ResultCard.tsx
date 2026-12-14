import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type {
  ConvertCard,
  EventsCard,
  MathCard,
  ResultCard as Card,
  Sky,
  TimeCard,
  WeatherCard,
} from '@/engine/cards';
import { t } from '@/i18n';
import { AppText, radius, space, Tappable } from '@/ui';

import { Icon } from './Icon';
import type { ChatTheme } from './theme';

/** The sky's icon. */
const skyIcon = (s: Sky) => `sky_${s}` as const;

const deg = (n: number) => `${n}°`;

/** The card's box. */
function Frame({ theme, children }: { theme: ChatTheme; children: ReactNode }) {
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
      {children}
    </View>
  );
}

function Weather({ c, theme }: { c: WeatherCard; theme: ChatTheme }) {
  return (
    <Frame theme={theme}>
      <View style={styles.top}>
        <Icon name={skyIcon(c.sky)} size={44} color={theme.text} />
        <View style={styles.grow}>
          <View style={styles.baseline}>
            {c.temp != null ? (
              <AppText variant="title" style={{ color: theme.text }}>
                {`${c.temp}°${c.unit}`}
              </AppText>
            ) : null}
            {c.lo != null ? (
              <AppText variant="bodySmall" style={{ color: theme.muted }}>
                {t('low {temp}', { temp: deg(c.lo) })}
              </AppText>
            ) : null}
          </View>
          <AppText variant="bodySmall" style={{ color: theme.text }}>
            {c.words}
          </AppText>
        </View>
        <AppText variant="bodySmall" style={[styles.where, { color: theme.muted }]}>
          {[c.place, c.when].filter(Boolean).join(' · ')}
        </AppText>
      </View>
      {c.note ? (
        <AppText variant="bodySmall" style={{ color: theme.text }}>
          {c.note}
        </AppText>
      ) : null}
      {c.hours.length > 1 ? (
        <View style={[styles.strip, { borderTopColor: theme.border }]}>
          {c.hours.map((h, i) => (
            <View key={i} style={styles.cell}>
              <AppText variant="caption" style={{ color: theme.muted }}>
                {h.at}
              </AppText>
              <Icon name={skyIcon(h.sky)} size={22} color={theme.text} />
              <AppText variant="bodySmall" style={{ color: theme.text }}>
                {deg(h.temp)}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
      {c.days.length ? (
        <View style={[styles.strip, { borderTopColor: theme.border }]}>
          {c.days.map((d, i) => (
            <View key={i} style={styles.cell}>
              <AppText variant="caption" style={{ color: theme.muted }}>
                {d.day}
              </AppText>
              <Icon name={skyIcon(d.sky)} size={22} color={theme.text} />
              <AppText variant="bodySmall" style={{ color: theme.text }}>
                {deg(d.hi)}
              </AppText>
              <AppText variant="caption" style={{ color: theme.muted }}>
                {deg(d.lo)}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </Frame>
  );
}

function Sum({ c, theme }: { c: MathCard; theme: ChatTheme }) {
  return (
    <Frame theme={theme}>
      <AppText variant="bodySmall" style={{ color: theme.muted }}>
        {c.expression}
      </AppText>
      <AppText variant="title" style={{ color: theme.text }} selectable>
        {`= ${c.result}`}
      </AppText>
    </Frame>
  );
}

function Convert({ c, theme }: { c: ConvertCard; theme: ChatTheme }) {
  return (
    <Frame theme={theme}>
      <View style={styles.baseline}>
        <View style={styles.grow}>
          <AppText variant="title" style={{ color: theme.text }} selectable>
            {c.to.value}
          </AppText>
          <AppText variant="bodySmall" style={{ color: theme.text }}>
            {c.to.unit}
          </AppText>
        </View>
        <Icon name="convert" size={20} color={theme.muted} />
        <View style={styles.right}>
          <AppText variant="body" style={{ color: theme.text }}>
            {c.from.value}
          </AppText>
          <AppText variant="bodySmall" style={{ color: theme.muted }}>
            {c.from.unit}
          </AppText>
        </View>
      </View>
      {c.note ? (
        <AppText variant="caption" style={{ color: theme.muted }}>
          {c.note}
        </AppText>
      ) : null}
    </Frame>
  );
}

function Time({ c, theme }: { c: TimeCard; theme: ChatTheme }) {
  return (
    <Frame theme={theme}>
      <View style={styles.top}>
        <Icon name="clock" size={32} color={theme.text} />
        <View style={styles.grow}>
          <AppText variant="title" style={{ color: theme.text }}>
            {c.time}
          </AppText>
          <AppText variant="bodySmall" style={{ color: theme.text }}>
            {[c.place, c.day].filter(Boolean).join(' · ')}
          </AppText>
        </View>
      </View>
      <AppText variant="caption" style={{ color: theme.muted }}>
        {c.note}
      </AppText>
    </Frame>
  );
}

function Events({
  c,
  theme,
  onOpen,
}: {
  c: EventsCard;
  theme: ChatTheme;
  onOpen?: (open: string) => void;
}) {
  return (
    <Frame theme={theme}>
      <View style={styles.baseline}>
        <Icon name="calendar" size={20} color={theme.muted} />
        <AppText variant="bodySmall" style={{ color: theme.muted }}>
          {c.heading}
        </AppText>
      </View>
      {c.rows.map((r, i) => {
        const body = (
          <>
            <View style={styles.when}>
              {r.day ? (
                <AppText variant="caption" style={{ color: theme.muted }}>
                  {r.day}
                </AppText>
              ) : null}
              <AppText variant="bodySmall" style={{ color: theme.muted }}>
                {r.time}
              </AppText>
            </View>
            <View style={styles.grow}>
              <AppText variant="body" style={{ color: theme.text }}>
                {r.title}
              </AppText>
              {r.place ? (
                <AppText variant="caption" style={{ color: theme.muted }}>
                  {r.place}
                </AppText>
              ) : null}
            </View>
          </>
        );
        return r.open && onOpen ? (
          <Tappable
            key={i}
            target
            feedback="dim"
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel={t('Open {title}', { title: r.title })}
            onPress={() => onOpen(r.open!)}
          >
            {body}
          </Tappable>
        ) : (
          <View key={i} style={styles.row}>
            {body}
          </View>
        );
      })}
      {c.more ? (
        <AppText variant="caption" style={{ color: theme.muted }}>
          {t('…and {n} more', { n: c.more })}
        </AppText>
      ) : null}
    </Frame>
  );
}

/**
 * A tool's structured answer drawn as a card, picked by its type (engine/cards.ts). Memoised: a
 * card never changes once it is shown. The bubble keeps the answer's words as its accessible name.
 */
export const ResultCardView = memo(function ResultCardView({
  card,
  theme,
  onOpen,
}: {
  card: Card;
  theme: ChatTheme;
  onOpen?: (open: string) => void;
}) {
  switch (card.type) {
    case 'weather':
      return <Weather c={card} theme={theme} />;
    case 'math':
      return <Sum c={card} theme={theme} />;
    case 'convert':
      return <Convert c={card} theme={theme} />;
    case 'time':
      return <Time c={card} theme={theme} />;
    case 'events':
      return <Events c={card} theme={theme} onOpen={onOpen} />;
  }
});

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    gap: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: space.md,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  grow: { flexGrow: 1, flexShrink: 1 },
  right: { alignItems: 'flex-end', flexShrink: 1 },
  // Wraps at the card's end edge (no physical left/right, so it mirrors).
  where: { alignSelf: 'flex-start', maxWidth: '40%', flexShrink: 1 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  strip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.sm,
  },
  cell: { alignItems: 'center', gap: space.xxs, flex: 1 },
  row: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: space.md,
    paddingVertical: space.xs,
  },
  when: { minWidth: 64 },
});
