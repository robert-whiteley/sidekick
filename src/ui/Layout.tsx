import { Stack } from 'expo-router';
import { type ReactNode, useRef } from 'react';
import {
  ScrollView,
  type ScrollViewInstance,
  type StyleProp,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';

import { t, useLanguage } from '@/i18n';
import { AppText } from './Text';
import { makeStyles, useColors } from './theme';
import { useInsets } from './insets';
import { useGrowingInput } from './input-height';
import { radius, space, type } from './tokens';

/** A settings / memory page: title in the header, scrolling themed content. */
export function Page({
  title,
  children,
  startAtEnd = false,
}: {
  title: string;
  children: ReactNode;
  /** Opens scrolled to the bottom (a stream read oldest first, like the chat), until touched. */
  startAtEnd?: boolean;
}) {
  const s = useStyles();
  const scroll = useRef<ScrollViewInstance>(null);
  const touched = useRef(false);
  useLanguage();
  const inset = useInsets();
  return (
    <>
      <Stack.Screen options={{ title: t(title) }} />
      <ScrollView
        ref={scroll}
        testID="page-scroll"
        onContentSizeChange={() => {
          if (startAtEnd && !touched.current) scroll.current?.scrollToEnd({ animated: false });
        }}
        onScrollBeginDrag={() => (touched.current = true)}
        style={s.page}
        // iPhone: the header can sit over the page (translucent), so the first lines were hidden
        // under it; the system adds the header's height here. Nothing is added where it doesn't.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.content,
          // Landscape: keep text out from under the notch / camera cut-out.
          { paddingLeft: space.lg + inset.left, paddingRight: space.lg + inset.right },
        ]}
        keyboardShouldPersistTaps="handled"
        // Dragging the page puts the docked bar's keyboard away.
        keyboardDismissMode="on-drag"
      >
        {children}
      </ScrollView>
    </>
  );
}

/** A group of rows under a section header (muted, sentence case on both platforms). */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  useLanguage();
  return (
    <View style={styles.section}>
      <AppText variant="label" tone="muted" accessibilityRole="header" style={styles.header}>
        {t(title)}
      </AppText>
      {children}
    </View>
  );
}

/** A filled card (drafts, notices that need a decision, media). */
export function Card({ children, tone }: { children: ReactNode; tone?: 'danger' }) {
  const s = useStyles();
  return <View style={[s.card, tone === 'danger' && s.cardDanger]}>{children}</View>;
}

export function Divider() {
  const c = useColors();
  return <View style={[styles.divider, { backgroundColor: c.border }]} />;
}

/** A themed text field (filled style). */
export function TextField(
  props: TextInputProps & {
    label?: string;
    containerStyle?: StyleProp<ViewStyle>;
    /** A multiline field grows with its text up to this many lines, then scrolls. */
    maxLines?: number;
  },
) {
  const c = useColors();
  const s = useStyles();
  useLanguage();
  const { label, style, containerStyle, maxLines = 8, ...rest } = props;
  const grow = useGrowingInput({
    lines: maxLines,
    lineHeight: type.body.lineHeight,
    padding: space.md * 2,
  });
  return (
    <View style={[styles.field, containerStyle]}>
      {label ? (
        <AppText variant="caption" tone="muted">
          {t(label)}
        </AppText>
      ) : null}
      <TextInput
        placeholderTextColor={c.faint}
        selectionColor={c.primary}
        {...rest}
        accessibilityLabel={
          t(rest.accessibilityLabel ?? label ?? props.placeholder ?? '') || undefined
        }
        placeholder={props.placeholder ? t(props.placeholder) : undefined}
        style={[
          s.input,
          rest.multiline && { ...grow.style, textAlignVertical: 'top' as const },
          style,
        ]}
        onContentSizeChange={(e) => {
          if (rest.multiline) grow.onContentSizeChange(e);
          rest.onContentSizeChange?.(e);
        }}
        scrollEnabled={rest.multiline ? true : undefined}
      />
    </View>
  );
}

/** Supporting paragraph text on a page (explanations under a section header). */
export function Paragraph({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  tone?: 'muted' | 'default' | 'danger';
}) {
  return (
    <AppText variant="bodySmall" tone={tone}>
      {children}
    </AppText>
  );
}

const useStyles = makeStyles((c) => ({
  page: { flex: 1, backgroundColor: c.bg },
  card: { backgroundColor: c.surface, borderRadius: radius.md, padding: space.lg, gap: space.sm },
  cardDanger: { borderWidth: 1, borderColor: c.danger },
  input: {
    ...type.body,
    color: c.text,
    backgroundColor: c.surface,
    borderRadius: radius.sm,
    borderBottomWidth: 1,
    borderBottomColor: c.muted,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 48,
  },
}));

const styles = StyleSheet.create({
  content: {
    paddingTop: space.sm,
    paddingBottom: space.xxxl,
    gap: space.sm,
  },
  section: { marginTop: space.lg, gap: space.sm },
  header: { paddingTop: space.sm, paddingBottom: space.xs },
  divider: { height: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  field: { gap: space.xs },
});
