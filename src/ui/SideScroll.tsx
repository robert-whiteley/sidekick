import type { Ref } from 'react';
import {
  ScrollView,
  type ScrollViewInstance,
  type ScrollViewProps,
  StyleSheet,
} from 'react-native';

/**
 * A row that scrolls sideways, as high as what is in it and no higher. React Native gives every
 * ScrollView, a sideways one too, flexGrow 1 and flexShrink 1. In the chat that let a row of two
 * photos grow with the whole conversation (112 high, drawn 474 to 773: emulator, 23 Dec), which
 * pushed everything after it past the end of the chat, where nothing could be scrolled to.
 * Every sideways row in the app is this one (__tests__/side-scroll-test.tsx).
 */
export function SideScroll({
  style,
  ref,
  ...rest
}: Omit<ScrollViewProps, 'horizontal'> & { ref?: Ref<ScrollViewInstance> }) {
  return <ScrollView ref={ref} horizontal {...rest} style={[sideFit.row, style]} />;
}

/** The same for a sideways FlatList. */
export const sideFit = StyleSheet.create({ row: { flexGrow: 0, flexShrink: 0 } });
