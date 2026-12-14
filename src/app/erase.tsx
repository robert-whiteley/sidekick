import { friendlyMessage } from '@/engine/friendly-error';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  Image,
  type LayoutChangeEvent,
  StyleSheet,
  View,
} from 'react-native';

import { t } from '@/i18n';
import { brushDots, fitRect, toPhoto } from '@/features/erase/erase-logic';
import { ShareFile } from '@/features/media/MomentPlayer';
import { erasePhoto } from '@/engine/photo-edit';
import { AppText, Button, IconButton, radius, space, useColors, useInsets } from '@/ui';

/** Brush radius as a fraction of the photo's shorter edge. */
const RADIUS = 0.035;

const fileUri = (p: string) => (p.includes('://') ? p : `file://${p}`);

/**
 * Erase an object: brush over it (or tap it), then Erase. MI-GAN fills the brushed area on the
 * phone (PhotoEdit.kt). The original is never changed; each result is a new copy to Save or
 * Share, and "Erase more" carries on from it. Opened from the chat's "Brush over it" button.
 */
export default function EraseScreen() {
  const c = useColors();
  const inset = useInsets();
  const { photo } = useLocalSearchParams<{ photo?: string }>();
  const [current, setCurrent] = useState<string | null>(photo ?? null);
  const [history, setHistory] = useState<string[]>([]);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [strokes, setStrokes] = useState<number[][]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const drawing = useRef<number[] | null>(null);

  useEffect(() => {
    if (!current) return;
    Image.getSize(
      fileUri(current),
      (w, h) => setSize({ w, h }),
      () => setStatus(t('Couldn’t open the photo.')),
    );
  }, [current]);

  const rect = useMemo(() => (size ? fitRect(size, box) : null), [size, box]);

  const point = (e: GestureResponderEvent) => {
    if (!rect) return null;
    return toPhoto(e.nativeEvent.locationX, e.nativeEvent.locationY, rect);
  };
  const start = (e: GestureResponderEvent) => {
    const p = point(e);
    if (!p || busy) return;
    drawing.current = [p.x, p.y];
    setStrokes((s) => [...s, drawing.current!]);
  };
  const move = (e: GestureResponderEvent) => {
    const p = point(e);
    if (!p || !drawing.current) return;
    drawing.current.push(p.x, p.y);
    setStrokes((s) => [...s.slice(0, -1), [...drawing.current!]]);
  };

  const erase = async () => {
    if (!current || !strokes.length) return;
    setBusy(true);
    setStatus(t('Filling it in…'));
    try {
      const r = await erasePhoto(current, strokes, RADIUS, setStatus);
      setHistory((h) => [...h, current]);
      setCurrent(r.path);
      setStrokes([]);
      setStatus(t('Done: if it isn’t right, undo or brush a bit wider.'));
    } catch (e) {
      setStatus(friendlyMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const undo = () => {
    if (strokes.length) return setStrokes((s) => s.slice(0, -1));
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setCurrent(prev);
    setStatus('');
  };

  const dots = rect && size ? brushDots(strokes, rect, RADIUS * Math.min(rect.w, rect.h)) : [];
  const edited = history.length > 0;

  return (
    <View
      style={[
        styles.page,
        {
          backgroundColor: c.bg,
          paddingBottom: space.lg + inset.bottom,
          paddingLeft: space.lg + inset.left,
          paddingRight: space.lg + inset.right,
        },
      ]}
    >
      <Stack.Screen options={{ title: t('Erase') }} />
      {current ? (
        <AppText variant="bodySmall" tone="muted">
          {t('Brush over what to remove, a little wider than it, then tap Erase.')}
        </AppText>
      ) : (
        // Opened without a photo (a link, or the photo was removed): say what to do instead of
        // showing an empty canvas and a button that can never be used.
        <AppText tone="muted">
          {t(
            'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.',
          )}
        </AppText>
      )}
      <View
        style={styles.canvas}
        onLayout={(e: LayoutChangeEvent) =>
          setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
        }
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={start}
        onResponderMove={move}
        onResponderRelease={() => (drawing.current = null)}
        accessibilityLabel={t('Photo. Drag over what to remove.')}
      >
        {current && rect ? (
          <Image
            source={{ uri: fileUri(current) }}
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
        {dots.map((d, i) => (
          <View
            key={i}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: d.x - d.r,
              top: d.y - d.r,
              width: d.r * 2,
              height: d.r * 2,
              borderRadius: d.r,
              backgroundColor: c.danger,
              opacity: 0.45,
            }}
          />
        ))}
      </View>
      {status ? (
        <AppText variant="bodySmall" tone="muted">
          {status}
        </AppText>
      ) : null}
      {current ? (
        <View style={styles.actions}>
          <IconButton
            name="undo"
            accessibilityLabel="Undo"
            disabled={busy || (!strokes.length && !edited)}
            onPress={undo}
            style={[styles.undo, { backgroundColor: c.surfaceHigh }]}
          />
          <View style={styles.main}>
            <Button
              title={edited && !strokes.length ? 'Erase more' : 'Erase'}
              variant="filled"
              block
              busy={busy}
              disabled={busy || !strokes.length}
              onPress={() => void erase()}
            />
          </View>
        </View>
      ) : null}
      {edited && current && !busy ? <ShareFile file={current} kind="photo" topic="edits" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingTop: space.lg, gap: space.md },
  canvas: { flex: 1, overflow: 'hidden' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  undo: { borderRadius: radius.full },
  main: { flex: 1 },
});
