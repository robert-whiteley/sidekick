import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  Image,
  type LayoutChangeEvent,
  Modal,
  StyleSheet,
  View,
} from 'react-native';

import { t } from '@/i18n';
import { fitRect, toPhoto } from '@/features/erase/erase-logic';
import { AppText, IconButton, radius, space, useColors, useInsets, useOnScreen } from '@/ui';
import { type Box, boxOf, usableBox } from './screen-crop-logic';

const fileUri = (p: string) => (p.includes('://') ? p : `file://${p}`);

/**
 * Pick part of the screenshot before asking: drag a box over it, then "Use this part". The
 * question is then asked about that part only (cut out on the phone; the screenshot itself is
 * not changed).
 */
export function ScreenCrop(props: {
  shot: string;
  onDone: (box: Box) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const inset = useInsets();
  useOnScreen('modal:crop', 'Full-screen editor open: crop the screenshot before asking about it');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [box, setBox] = useState<Box | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    Image.getSize(
      fileUri(props.shot),
      (w, h) => setSize({ w, h }),
      () => props.onClose(),
    );
    // Only the screenshot decides the size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.shot]);

  const rect = useMemo(() => (size ? fitRect(size, area) : null), [size, area]);
  const point = (e: GestureResponderEvent) =>
    rect ? toPhoto(e.nativeEvent.locationX, e.nativeEvent.locationY, rect) : null;
  const start = (e: GestureResponderEvent) => {
    const p = point(e);
    if (!p) return;
    from.current = p;
    setBox(null);
  };
  const move = (e: GestureResponderEvent) => {
    const p = point(e);
    if (p && from.current) setBox(boxOf(from.current, p));
  };

  return (
    <Modal visible animationType="fade" onRequestClose={props.onClose}>
      <View
        style={[
          styles.page,
          {
            backgroundColor: c.bg,
            paddingTop: inset.top + space.lg,
            paddingBottom: inset.bottom + space.lg,
            paddingLeft: inset.left + space.lg,
            paddingRight: inset.right + space.lg,
          },
        ]}
      >
        <View style={styles.header}>
          <IconButton
            name="close"
            accessibilityLabel={t('Cancel')}
            onPress={props.onClose}
            style={[styles.round, { backgroundColor: c.surfaceHigh }]}
          />
          <AppText variant="bodySmall" tone="muted" style={styles.hint}>
            {t('Drag a box over the part you want to ask about.')}
          </AppText>
        </View>
        <View
          style={styles.canvas}
          onLayout={(e: LayoutChangeEvent) =>
            setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
          }
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={start}
          onResponderMove={move}
          onResponderRelease={() => (from.current = null)}
          accessibilityLabel={t('Screenshot. Drag a box over the part to ask about.')}
        >
          {rect ? (
            <Image
              source={{ uri: fileUri(props.shot) }}
              style={{
                position: 'absolute',
                left: rect.x,
                top: rect.y,
                width: rect.w,
                height: rect.h,
              }}
              resizeMode="stretch"
            />
          ) : null}
          {rect && box ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: rect.x + box.x * rect.w,
                top: rect.y + box.y * rect.h,
                width: box.w * rect.w,
                height: box.h * rect.h,
                borderWidth: 2,
                borderColor: c.primary,
                backgroundColor: `${c.primary}33`,
              }}
            />
          ) : null}
        </View>
        <View style={styles.confirm}>
          <IconButton
            name="check"
            size={28}
            color={c.onPrimary}
            accessibilityLabel={t('Use this part')}
            disabled={!usableBox(box)}
            onPress={() => (usableBox(box) ? props.onDone(box) : undefined)}
            style={[styles.use, { backgroundColor: c.primary }]}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, gap: space.md },
  canvas: { flex: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  hint: { flex: 1 },
  round: { borderRadius: radius.full },
  confirm: { alignItems: 'center' },
  use: { width: 64, height: 64, borderRadius: 32 },
});
