import { useRef, useState } from 'react';
import { type LayoutChangeEvent, type ScrollViewInstance, StyleSheet, View } from 'react-native';

import { t as tr, useLanguage } from '@/i18n';
import { SideScroll } from './SideScroll';
import { Tappable } from './Tappable';
import { AppText } from './Text';
import { useColors } from './theme';
import { space, TOUCH } from './tokens';

/**
 * Material scrollable tabs: switch between views of one screen (Memory: You, People, …).
 * The selected tab has a primary underline; the bar scrolls sideways when tabs don't fit, and an
 * edge fades out where more tabs are hidden (large text clips them), so it reads as a row to
 * scroll, not as missing tabs. Opening a page on a tab off screen scrolls that tab into view.
 */
const FADE_STEPS = 6;
const FADE_WIDTH = 36;

/** A strip of the page colour that thickens toward `side`'s edge (no gradient library needed). */
function Fade({ side, color }: { side: 'left' | 'right'; color: string }) {
  const w = FADE_WIDTH / FADE_STEPS;
  return (
    <View
      pointerEvents="none"
      style={[styles.fade, side === 'left' ? { left: 0 } : { right: 0 }]}
      testID={`tabs-fade-${side}`}
    >
      {Array.from({ length: FADE_STEPS }, (_, i) => {
        const k = side === 'left' ? FADE_STEPS - 1 - i : i;
        return (
          <View
            key={i}
            style={{ width: w, backgroundColor: color, opacity: (k + 1) / (FADE_STEPS + 1) }}
          />
        );
      })}
    </View>
  );
}

export function Tabs<T extends string>(props: {
  tabs: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const c = useColors();
  useLanguage();
  const scroll = useRef<ScrollViewInstance>(null);
  const spots = useRef(new Map<string, { x: number; w: number }>());
  const [x, setX] = useState(0);
  const [width, setWidth] = useState(0);
  const [content, setContent] = useState(0);
  const moreLeft = x > 4;
  const moreRight = content > width + 4 && x + width < content - 4;
  const reveal = (id: string) => {
    const spot = spots.current.get(id);
    if (!spot || !width) return;
    if (spot.x < x)
      scroll.current?.scrollTo({ x: Math.max(0, spot.x - FADE_WIDTH), animated: false });
    else if (spot.x + spot.w > x + width)
      scroll.current?.scrollTo({ x: spot.x + spot.w - width + FADE_WIDTH, animated: false });
  };
  return (
    <View style={[styles.bar, { borderColor: c.border }]}>
      <SideScroll
        ref={scroll}

        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        testID="tabs-scroll"
        scrollEventThrottle={32}
        onScroll={(e) => setX(e.nativeEvent.contentOffset.x)}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => {
          setContent(w);
          reveal(props.value);
        }}
      >
        {props.tabs.map((t) => {
          const on = t.id === props.value;
          return (
            <Tappable
              key={t.id}
              onLayout={(e) =>
                spots.current.set(t.id, {
                  x: e.nativeEvent.layout.x,
                  w: e.nativeEvent.layout.width,
                })
              }
              onPress={() => props.onChange(t.id)}
              hitSlop={0}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
            >
              <AppText variant="label" tone={on ? 'primary' : 'muted'}>
                {tr(t.label)}
              </AppText>
              <View
                style={[styles.indicator, { backgroundColor: on ? c.primary : 'transparent' }]}
              />
            </Tappable>
          );
        })}
      </SideScroll>
      {moreLeft ? <Fade side="left" color={c.bg} /> : null}
      {moreRight ? <Fade side="right" color={c.bg} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, bottom: 0, flexDirection: 'row' },
  bar: { borderBottomWidth: StyleSheet.hairlineWidth, marginHorizontal: -space.lg },
  tab: {
    minHeight: TOUCH,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  indicator: {
    position: 'absolute',
    left: space.sm,
    right: space.sm,
    bottom: 0,
    height: 3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
});
