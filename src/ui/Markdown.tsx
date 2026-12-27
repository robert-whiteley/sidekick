import { memo, useMemo } from 'react';
import {
  type AccessibilityActionEvent,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useCopied } from './copy';
import { Icon } from './Icon';
import { type Align, parseMarkdown, type Span, tableRowText } from './markdown-logic';
import { SideScroll } from './SideScroll';
import { Tappable } from './Tappable';
import { AppText } from './Text';
import { makeStyles, useColors } from './theme';
import { radius, space, type TypeVariant } from './tokens';

/** The phone's own fixed-width font. */
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** A link opens in the phone's browser (or mail app) only when tapped; nothing is fetched here. */
const openLink = (href: string) => void Linking.openURL(href).catch(() => {});

function Spans({ spans, codeBg }: { spans: Span[]; codeBg?: string }) {
  return (
    <>
      {spans.map((s, i) =>
        s.href ? (
          <Text
            key={i}
            style={styles.link}
            onPress={() => openLink(s.href!)}
            accessibilityRole="link"
            accessibilityHint="Opens in your browser"
          >
            {s.text}
          </Text>
        ) : s.code ? (
          <Text key={i} style={[styles.mono, codeBg ? { backgroundColor: codeBg } : null]}>
            {s.text}
          </Text>
        ) : s.bold || s.italic ? (
          // Nested in an AppText: inherits its size and colour.
          <Text key={i} style={[s.bold && styles.bold, s.italic && styles.italic]}>
            {s.text}
          </Text>
        ) : (
          s.text
        ),
      )}
    </>
  );
}

/**
 * A data row as one item for a screen reader, naming its columns. A screen reader may not focus
 * the links inside such an item, so each is also offered as one of the row's actions. A row with
 * nothing in it is left as it is.
 */
function rowA11y(header: Span[][], row: Span[][]) {
  const label = tableRowText(header, row);
  if (!label) return undefined;
  const links = row.flat().filter((x) => x.href);
  return {
    accessible: true,
    accessibilityLabel: label,
    accessibilityActions: links.map((x, i) => ({ name: `link${i}`, label: x.text })),
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      const link = links[Number(e.nativeEvent.actionName.slice('link'.length))];
      if (link) openLink(link.href!);
    },
  };
}

/** A fenced code block: fixed-width, scrolls sideways (lines aren't wrapped), with Copy. */
function CodeBlock(props: {
  text: string;
  lang: string;
  tone?: { color: string };
  bg: string;
  border: string;
  faint: string;
  selectable?: boolean;
  onCopy?: (text: string) => void;
}) {
  const { copied, copy } = useCopied(props.onCopy);
  return (
    <View style={[styles.code, { backgroundColor: props.bg, borderColor: props.border }]}>
      <View style={styles.codeHead}>
        <AppText variant="caption" style={[styles.flex, { color: props.faint }]}>
          {props.lang}
        </AppText>
        <Tappable
          feedback="dim"
          onPress={() => copy(props.text)}
          accessibilityRole="button"
          accessibilityLabel={copied ? 'Copied' : 'Copy code'}
          style={styles.codeCopy}
        >
          <Icon name={copied ? 'check' : 'copy'} size={16} color={props.faint} />
          <AppText variant="caption" style={{ color: props.faint }}>
            {copied ? 'Copied' : 'Copy'}
          </AppText>
        </Tappable>
      </View>
      <SideScroll showsHorizontalScrollIndicator contentContainerStyle={styles.codeBody}>
        <AppText
          variant="bodySmall"
          selectable={props.selectable}
          style={[props.tone, styles.mono]}
        >
          {props.text}
        </AppText>
      </SideScroll>
    </View>
  );
}

/**
 * A typed answer with simple formatting (lists, steps, bold, code, links, small tables;
 * markdown-logic.ts), in the screen's colour scheme. Plain text looks exactly like an AppText.
 */
export const Markdown = memo(function Markdown({
  text,
  color,
  variant = 'chat',
  surface,
  border,
  faint,
  selectable,
  onCopy,
}: {
  text: string;
  /** Text colour (the chat's own theme); default the scheme's text colour. */
  color?: string;
  variant?: TypeVariant;
  /** Code backgrounds, borders and the code block's label (the chat's own theme). */
  surface?: string;
  border?: string;
  faint?: string;
  /** The text can be selected (press and drag) to copy part of it. */
  selectable?: boolean;
  /** Copy a code block (default: to the clipboard). */
  onCopy?: (text: string) => void;
}) {
  const s = useStyles();
  const c = useColors();
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  const tone = color ? { color } : undefined;
  const codeBg = surface ?? c.surface;
  const spans = (x: Span[]) => <Spans spans={x} codeBg={codeBg} />;
  return (
    <View style={styles.col}>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'para':
            return (
              <AppText key={i} variant={variant} style={tone} selectable={selectable}>
                {spans(b.spans)}
              </AppText>
            );
          case 'heading':
            // # and ## a step larger than the text; ### and below the text's size, bold. Marked
            // as a heading, so a screen reader that moves by headings stops here.
            return (
              <AppText
                key={i}
                variant={b.level <= 2 && variant === 'chat' ? 'titleSmall' : variant}
                style={[tone, styles.bold, i > 0 && styles.headingGap]}
                selectable={selectable}
                accessibilityRole="header"
              >
                {spans(b.spans)}
              </AppText>
            );
          case 'rule':
            return (
              <View
                key={i}
                style={[styles.rule, { backgroundColor: border ?? c.border }]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            );
          case 'quote':
            return (
              <View key={i} style={[styles.quote, { borderLeftColor: border ?? c.border }]}>
                <AppText variant={variant} style={[tone, styles.italic]} selectable={selectable}>
                  {spans(b.spans)}
                </AppText>
              </View>
            );
          case 'item':
            return (
              <View key={i} style={[styles.item, { marginStart: b.indent * space.lg }]}>
                {/* Step numbers right-aligned in figures of one width, so 9. and 10. line up. */}
                <AppText
                  variant={variant}
                  style={[tone, styles.marker, /\d/.test(b.marker) && styles.number]}
                >
                  {b.marker}
                </AppText>
                <AppText variant={variant} style={[tone, styles.itemText]} selectable={selectable}>
                  {spans(b.spans)}
                </AppText>
              </View>
            );
          case 'code':
            return (
              <CodeBlock
                key={i}
                text={b.text}
                lang={b.lang}
                tone={tone}
                bg={codeBg}
                border={border ?? c.border}
                faint={faint ?? c.faint}
                selectable={selectable}
                onCopy={onCopy}
              />
            );
          case 'table': {
            // A table of more than three columns keeps each column readable and scrolls
            // sideways in the bubble, as a code block does, instead of squeezing every cell.
            const wide = b.header.length > WIDE_COLUMNS;
            const grid = (
              <View style={[s.table, wide && { minWidth: b.header.length * WIDE_CELL }]}>
                {[b.header, ...b.rows].map((row, r) => (
                  <View
                    key={r}
                    style={[styles.tr, r > 0 && s.rowLine, r === 0 && s.head]}
                    {...(r > 0 ? rowA11y(b.header, row) : undefined)}
                  >
                    {b.header.map((_, col) => (
                      <AppText
                        key={col}
                        variant="bodySmall"
                        style={[
                          tone,
                          styles.td,
                          { textAlign: TEXT_ALIGN[b.align[col] ?? 'left'] },
                          r === 0 && styles.bold,
                        ]}
                        selectable={selectable}
                      >
                        {spans(row[col] ?? [])}
                      </AppText>
                    ))}
                  </View>
                ))}
              </View>
            );
            return wide ? (
              <SideScroll key={i} showsHorizontalScrollIndicator>
                {grid}
              </SideScroll>
            ) : (
              <View key={i}>{grid}</View>
            );
          }
        }
      })}
    </View>
  );
});

/** Up to this many columns a table fits the bubble's width; more scroll sideways. */
const WIDE_COLUMNS = 3;
/** The narrowest a column of a wide table is drawn. */
const WIDE_CELL = 112;
const TEXT_ALIGN: Record<Align, 'left' | 'center' | 'right'> = {
  left: 'left',
  center: 'center',
  right: 'right',
};

const styles = StyleSheet.create({
  col: { gap: space.sm, alignSelf: 'stretch' },
  headingGap: { marginTop: space.xs },
  rule: { height: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginVertical: space.xs },
  number: { minWidth: space.xl, textAlign: 'right', fontVariant: ['tabular-nums'] },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  mono: { fontFamily: MONO },
  link: { textDecorationLine: 'underline' },
  code: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, overflow: 'hidden' },
  codeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: space.md,
    minHeight: space.xxl,
  },
  codeCopy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  codeBody: { paddingHorizontal: space.md, paddingBottom: space.sm },
  quote: { borderStartWidth: 3, paddingStart: space.md },
  item: { flexDirection: 'row', gap: space.sm },
  marker: { minWidth: space.lg },
  // Not flex: 1 (a flexBasis of 0): in a parent sized to its content, such as a chat bubble, the
  // text then adds no width, and a list-only answer drew its items about 0 wide, one letter per
  // line (phone, vc16). From its own width it grows to fill the row and shrinks to wrap.
  itemText: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  flex: { flex: 1 },
  tr: { flexDirection: 'row' },
  td: { flex: 1, paddingHorizontal: space.sm, paddingVertical: space.xs },
});

const useStyles = makeStyles((c) => ({
  table: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.border,
    borderRadius: radius.md,
    overflow: 'hidden' as const,
  },
  head: { backgroundColor: c.surface },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
}));
