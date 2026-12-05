/**
 * Sidekick's camera preview with its controls: the side and lens, zoom (buttons and two
 * fingers), the light, flash, self-timer, photo or video, and a tap to focus. The state is
 * ask-camera.ts, so a change asked for by voice shows here at once. The shutter itself, and
 * what happens to a shot, stay with the Ask screen.
 */
import { CameraView } from 'expo-camera';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { type GestureResponderEvent, Platform, StyleSheet, View } from 'react-native';

import {
  askCameraClosed,
  askCameraReady,
  askCameraState,
  changeAskCamera,
  focusAskCamera,
  onAskCamera,
  setAskShot,
  zoomAskCamera,
} from '@/engine/ask-camera';
import {
  type Flash,
  IPHONE_LENS,
  nextFlash,
  nextTimer,
  pinchZoom,
  zoomLabel,
  zoomStops,
} from '@/engine/ask-camera-logic';
import { AppText, DARK_COLORS as MEDIA, IconButton, radius, space, Tappable } from '@/ui';
import type { IconName } from '@/ui/Icon';

export type AskCameraHandle = {
  takePictureAsync: (o?: {
    quality?: number;
    shutterSound?: boolean;
  }) => Promise<{ uri: string } | undefined>;
  /** Films until [seconds] have passed or stopClip is called; the clip's file, or null. */
  recordClip: (seconds: number) => Promise<string | null>;
  stopClip: () => void;
};

const FLASH_ICON: Record<Flash, IconName> = {
  off: 'flashOff',
  on: 'flashOn',
  auto: 'flashAuto',
};
const FLASH_LABEL: Record<Flash, string> = {
  off: 'Flash off',
  on: 'Flash on',
  auto: 'Flash when it is dark',
};

/** Two fingers' distance apart. */
const gap = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

export const AskCameraView = forwardRef<
  AskCameraHandle,
  {
    onReady: () => void;
    /** No microphone permission: clips are filmed without sound. */
    mute: boolean;
    /** Seconds left on the self-timer, while it runs. */
    count: number | null;
    /** A clip is being filmed. */
    filming: boolean;
  }
>(function AskCameraView({ onReady, mute, count, filming }, ref) {
  const camera = useRef<CameraView>(null);
  const { setup, can } = useSyncExternalStore(onAskCamera, askCameraState, askCameraState);
  const [box, setBox] = useState({ width: 1, height: 1 });
  const [focusAt, setFocusAt] = useState<{ x: number; y: number } | null>(null);
  const pinch = useRef<{ zoom: number; gap: number } | null>(null);
  const tap = useRef<{ x: number; y: number; at: number } | null>(null);

  useEffect(() => askCameraClosed, []);
  useEffect(() => {
    if (!focusAt) return;
    const t = setTimeout(() => setFocusAt(null), 1200);
    return () => clearTimeout(t);
  }, [focusAt]);

  useImperativeHandle(ref, () => ({
    takePictureAsync: async (o) => camera.current?.takePictureAsync(o),
    recordClip: async (seconds) => {
      const clip = await camera.current?.recordAsync({ maxDuration: seconds });
      return clip?.uri ?? null;
    },
    stopClip: () => void camera.current?.stopRecording(),
  }));

  const stops = zoomStops(setup, can);
  const video = setup.shot === 'video';

  return (
    <View
      style={styles.fill}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
      // Two fingers zoom; one tap focuses there.
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => {
        const t = e.nativeEvent;
        tap.current = { x: t.locationX, y: t.locationY, at: Date.now() };
      }}
      onResponderMove={(e) => {
        const g = gap(e);
        if (!g) return;
        tap.current = null;
        if (!pinch.current) pinch.current = { zoom: askCameraState().setup.zoom, gap: g };
        else zoomAskCamera(pinchZoom(pinch.current.zoom, pinch.current.gap, g, can));
      }}
      onResponderRelease={() => {
        pinch.current = null;
        const t = tap.current;
        tap.current = null;
        if (!t || Date.now() - t.at > 400 || !can.focus) return;
        setFocusAt({ x: t.x, y: t.y });
        focusAskCamera(t.x / box.width, t.y / box.height);
      }}
    >
      <CameraView
        ref={camera}
        style={styles.fill}
        pointerEvents="none"
        facing={setup.facing}
        // iPhone: each lens is a camera of its own. Android: a place in the zoom range, set
        // through the native module (ask-camera.ts), as are zoom and brightness on both.
        selectedLens={
          Platform.OS === 'ios' && setup.facing === 'back' ? IPHONE_LENS[setup.lens] : undefined
        }
        enableTorch={setup.torch}
        flash={setup.flash}
        mode={video ? 'video' : 'picture'}
        mute={mute}
        onCameraReady={() => {
          askCameraReady();
          onReady();
        }}
      />
      {focusAt ? (
        <View
          pointerEvents="none"
          style={[styles.focus, { left: focusAt.x - 28, top: focusAt.y - 28 }]}
        />
      ) : null}
      {count ? (
        <View pointerEvents="none" style={styles.count}>
          <AppText variant="headline" tone="onMedia">
            {count}
          </AppText>
        </View>
      ) : null}
      {filming ? null : (
        <>
          {stops.length || setup.zoom !== 1 ? (
            <View style={styles.zoom} pointerEvents="box-none">
              {stops.map((s) => (
                <Tappable
                  key={s.label}
                  feedback="dim"
                  style={[styles.stop, s.on && styles.stopOn]}
                  onPress={() => void changeAskCamera({ lens: s.lens, zoom: s.zoom })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: s.on }}
                  accessibilityLabel={
                    s.lens === 'wide'
                      ? 'Wide camera'
                      : s.lens === 'tele'
                        ? 'Telephoto camera'
                        : `Zoom ${s.label}`
                  }
                >
                  <AppText variant="caption" tone="onMedia">
                    {s.label}
                  </AppText>
                </Tappable>
              ))}
              {stops.some((s) => s.on) ? null : (
                <View style={[styles.stop, styles.stopOn]}>
                  <AppText variant="caption" tone="onMedia">
                    {zoomLabel(setup.zoom)}
                  </AppText>
                </View>
              )}
            </View>
          ) : null}
          <View style={styles.left} pointerEvents="box-none">
            <IconButton
              name="flipCamera"
              size={20}
              color={MEDIA.onMedia}
              style={styles.button}
              onPress={() => void changeAskCamera({ lens: 'flip' })}
              accessibilityLabel={
                setup.facing === 'back' ? 'Use the front camera' : 'Use the back camera'
              }
            />
            {setup.facing === 'back' && can.torch ? (
              <IconButton
                name="torch"
                size={20}
                color={MEDIA.onMedia}
                role="switch"
                selected={setup.torch}
                style={styles.button}
                onPress={() => void changeAskCamera({ torch: !setup.torch })}
                accessibilityLabel="Light"
              />
            ) : null}
          </View>
          <View style={styles.right} pointerEvents="box-none">
            <IconButton
              name={FLASH_ICON[setup.flash]}
              size={20}
              color={MEDIA.onMedia}
              style={styles.button}
              onPress={() => void changeAskCamera({ flash: nextFlash(setup.flash) })}
              accessibilityLabel={FLASH_LABEL[setup.flash]}
            />
            <IconButton
              name="timer"
              size={20}
              color={MEDIA.onMedia}
              selected={setup.timer > 0}
              style={styles.button}
              onPress={() => void changeAskCamera({ timer: nextTimer(setup.timer) })}
              accessibilityLabel={
                setup.timer ? `Self-timer ${setup.timer} seconds` : 'Self-timer off'
              }
            />
            <IconButton
              name="video"
              size={20}
              color={MEDIA.onMedia}
              role="switch"
              selected={video}
              style={styles.button}
              onPress={() => setAskShot(video ? 'photo' : 'video')}
              accessibilityLabel="Film a short video"
            />
          </View>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  focus: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: MEDIA.onMedia,
  },
  count: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoom: {
    position: 'absolute',
    bottom: space.md + 56 + space.xs,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: space.xs,
  },
  stop: {
    minWidth: 40,
    alignItems: 'center',
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: MEDIA.mediaScrim,
  },
  stopOn: { borderWidth: 1, borderColor: MEDIA.onMedia },
  left: { position: 'absolute', left: space.xs, bottom: space.md, flexDirection: 'row' },
  // Down the side under the close button: beside the shutter there is no room on a narrow phone.
  right: { position: 'absolute', right: space.xs, top: space.xs + 48 },
  button: { backgroundColor: MEDIA.mediaScrim, borderRadius: radius.full },
});
