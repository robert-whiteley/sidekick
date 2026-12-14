import { StyleSheet, View } from 'react-native';

import { t, useLanguage } from '@/i18n';
import { Tappable } from './Tappable';
import { AppText } from './Text';
import { useColors } from './theme';
import { radius, space, TOUCH } from './tokens';

/**
 * Segmented control (one look on Android and iOS): only for 2–3 short, mutually exclusive options shown together
 * (sort order, a view filter). Settings with more options use ChoiceRow (a bottom sheet).
 */
export function Segmented<T extends string | number>(props: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  useLanguage();
  return (
    <View
      style={[styles.group, { borderColor: c.border }]}
      accessibilityRole="radiogroup"
      accessibilityLabel={props.accessibilityLabel ? t(props.accessibilityLabel) : undefined}
    >
      {props.options.map((o, i) => {
        const on = o.value === props.value;
        return (
          <Tappable
            key={String(o.value)}
            onPress={() => props.onChange(o.value)}
            hitSlop={0}
            feedback="dim"
            style={[
              styles.seg,
              i > 0 && { borderStartWidth: 1, borderColor: c.border },
              on && { backgroundColor: c.primaryContainer },
            ]}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
          >
            <AppText
              variant="label"
              // Wraps at large text sizes (one line clipped, or ran off the screen).
              style={[styles.label, { color: on ? c.onPrimaryContainer : c.text }]}
            >
              {t(o.label)}
            </AppText>
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  label: { flexShrink: 1, textAlign: 'center' },
  seg: {
    flexShrink: 1,
    minHeight: TOUCH,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
