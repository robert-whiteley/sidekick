import { useState } from 'react';
import { type TextInputProps, useWindowDimensions } from 'react-native';

/**
 * How tall a growing text box may get before it scrolls: whole lines of its text at the phone's
 * font size, plus its own padding. A fixed pixel cap showed under two lines at a large font size
 * (owner, 14 Dec: "the field doesn't grow"), so the cap is counted in lines, never in pixels.
 */
export function growMaxHeight(
  lines: number,
  lineHeight: number,
  fontScale: number,
  padding: number,
) {
  return Math.round(lines * lineHeight * Math.max(1, fontScale) + padding);
}

/** True once the text runs onto a second line (the box then gets rounded corners, not a pill). */
export function isMultiLine(contentHeight: number, lineHeight: number, fontScale: number) {
  return contentHeight > lineHeight * Math.max(1, fontScale) * 1.5;
}

/** growMaxHeight for the current font scale. */
export function useGrowMaxHeight(lines: number, lineHeight: number, padding: number) {
  const { fontScale } = useWindowDimensions();
  return growMaxHeight(lines, lineHeight, fontScale, padding);
}

/** A growing multiline field: spread `props` on the TextInput, and `style` on its style. */
export function useGrowingInput(opts: {
  lines: number;
  lineHeight: number;
  /** The field's own vertical padding, top plus bottom. */
  padding: number;
}) {
  const { fontScale } = useWindowDimensions();
  const [content, setContent] = useState(0);
  const max = growMaxHeight(opts.lines, opts.lineHeight, fontScale, opts.padding);
  return {
    // The field grows by itself with its text (a multiline TextInput has no fixed height); this
    // only stops it at `lines` lines, where it scrolls. Its container must not give it a flex
    // basis of 0 (a `flex: 1` field in a column was cut to one line: emulator, 14 Dec).
    style: { maxHeight: max },
    onContentSizeChange: ((e) => setContent(e.nativeEvent.contentSize.height)) as NonNullable<
      TextInputProps['onContentSizeChange']
    >,
    /** The text runs onto a second line. */
    multi: isMultiLine(content, opts.lineHeight, fontScale),
    scrollEnabled: true,
  };
}

/**
 * A height cap for a block that scrolls inside a screen (the docked bar's answer, the live
 * transcript): `base` dp at the normal font, growing with the phone's font size so the same
 * number of lines shows, but never more than `share` of the window (a small screen with the
 * keyboard up still has room for the field).
 */
export function scrollCap(base: number, fontScale: number, windowHeight: number, share = 0.4) {
  return Math.round(Math.min(base * Math.max(1, fontScale), windowHeight * share));
}

export function useScrollCap(base: number, share = 0.4) {
  const { fontScale, height } = useWindowDimensions();
  return scrollCap(base, fontScale, height, share);
}
