import { useWindowDimensions } from 'react-native';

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

/** The phone's font scale (system text size). */
export function useFontScale() {
  return useWindowDimensions().fontScale;
}
