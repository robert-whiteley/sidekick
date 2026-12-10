/**
 * Sidekick's full-screen camera, laid out as a camera app is: the preview fills the screen; the
 * top bar has close (left) and the toggles (flash, timer, light, grid) as icon buttons; the
 * bottom has the zoom pill, the modes row (photo, video; swipe it) and the shutter row (gallery
 * left, shutter in the middle, flip right). Pinch zooms, a tap focuses (with a brightness slider
 * beside the ring), a double tap flips. After a photo, Retake or Use photo. The state is
 * ask-camera.ts, so a change asked for by voice shows here at once; what happens to a shot stays
 * with the Ask screen. The gestures and sizes are camera-ui-logic.ts.
 */
import { CameraView } from 'expo-camera';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Animated,
  type GestureResponderEvent,
  Image,
  Platform,
  StyleSheet,
  View,
} from 'react-native';

import {
  askCameraClosed,
  askCameraReady,
  askCameraState,
  changeAskCamera,
  focusAskCamera,
  onAskCamera,
  setAskExposure,
  setAskShot,
  zoomAskCamera,
} from '@/engine/ask-camera';
import {
  clampZoom,
  type Flash,
  IPHONE_LENS,
  nextFlash,
  nextTimer,
} from '@/engine/ask-camera-logic';
import {
  CAM,
  clock,
  exposureAt,
  exposureFrac,
  exposurePlace,
  MODES,
  type Pill,
  PreviewGestures,
  swipeMode,
  zoomPill,
} from '@/engine/camera-ui-logic';
import { t } from '@/i18n';
import { AppText, DARK_COLORS as MEDIA, Icon, IconButton, radius, space, Tappable } from '@/ui';
import type { IconName } from '@/ui/Icon';
import { useInsets } from '@/ui/insets';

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
const flashLabel = (f: Flash) =>
  f === 'off' ? t('Flash off') : f === 'on' ? t('Flash on') : t('Flash when it is dark');

/** The grid stays as chosen while the app runs. */
let gridWanted = false;
const RING = 64;
const SLIDER_H = 144;

const pillLabel = (p: Pill) =>
  p.lens === 'wide'
    ? t('Wide camera')
    : p.lens === 'tele'
      ? t('Telephoto camera')
      : t('Zoom {zoom}', { zoom: p.label });

/** A translucent round icon button: the one look of every secondary control. */
function RoundButton(props: {
  name: IconName;
  label: string;
  onPress: () => void;
  selected?: boolean;
  role?: 'button' | 'switch';
  size?: number;
}) {
  return (
    <IconButton
      name={props.name}
      size={props.size ?? 22}
      color={MEDIA.onMedia}
      role={props.role}
      selected={props.selected}
      style={styles.round}
      onPress={props.onPress}
      accessibilityLabel={props.label}
    />
  );
}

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
    /** The shutter is held to save the shot to memory. */
    capturing: boolean;
    onClose: () => void;
    onShutter: () => void;
    onShutterHold: () => void;
    onShutterRelease: () => void;
    onGallery: () => void;
    /** A photo just taken, waiting for Use photo or Retake. */
    review: string | null;
    onUse: () => void;
    onRetake: () => void;
  }
>(function AskCameraView(p, ref) {
  const { onReady, mute, count, filming } = p;
  const camera = useRef<CameraView>(null);
  const { setup, can } = useSyncExternalStore(onAskCamera, askCameraState, askCameraState);
  const insets = useInsets();
  const [box, setBox] = useState({ width: 1, height: 1 });
  const [focusAt, setFocusAt] = useState<{ x: number; y: number; n: number } | null>(null);
  const [grid, setGrid] = useState(gridWanted);
  const [since, setSince] = useState(0);
  const ring = useState(() => new Animated.Value(1))[0];
  const swipe = useRef<number | null>(null);

  const gestures = useMemo(
    () =>
      new PreviewGestures(
        () => askCameraState().can,
        () => askCameraState().setup.zoom,
        clampZoom,
      ),
    [],
  );

  useEffect(() => askCameraClosed, []);
  // The ring and the brightness slider stay a few seconds after a tap (longer while it is moved).
  useEffect(() => {
    if (!focusAt) return;
    const timer = setTimeout(() => setFocusAt(null), 3500);
    return () => clearTimeout(timer);
  }, [focusAt]);
  useEffect(() => {
    if (!focusAt) return;
    ring.setValue(1.4);
    Animated.timing(ring, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [focusAt?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!filming) return;
    const start = Date.now();
    const id = setInterval(() => setSince(Date.now() - start), 250);
    return () => {
      clearInterval(id);
      setSince(0);
    };
  }, [filming]);

  useImperativeHandle(ref, () => ({
    takePictureAsync: async (o) => camera.current?.takePictureAsync(o),
    recordClip: async (seconds) => {
      const clip = await camera.current?.recordAsync({ maxDuration: seconds });
      return clip?.uri ?? null;
    },
    stopClip: () => void camera.current?.stopRecording(),
  }));

  const touches = (e: GestureResponderEvent) =>
    e.nativeEvent.touches.map((x) => ({ x: x.locationX, y: x.locationY }));
  const act = (out: ReturnType<PreviewGestures['end']>) => {
    if (!out) return;
    if (out.kind === 'zoom') zoomAskCamera(out.zoom);
    else if (out.kind === 'flip') {
      setFocusAt(null);
      void changeAskCamera({ lens: 'flip' });
    } else if (askCameraState().can.focus) {
      setFocusAt({ x: out.at.x, y: out.at.y, n: Date.now() });
      focusAskCamera(out.at.x / box.width, out.at.y / box.height);
    } else setFocusAt({ x: out.at.x, y: out.at.y, n: Date.now() });
  };

  const pills = zoomPill(setup, can);
  const video = setup.shot === 'video';
  const reviewing = !!p.review;
  const toggles = !filming && !reviewing;
  const side = focusAt ? exposurePlace(focusAt, box.width).side : 'right';
  const sliderTop = focusAt
    ? Math.min(
        Math.max(focusAt.y - SLIDER_H / 2, insets.top + CAM.touch + CAM.gap * 2),
        box.height - SLIDER_H - 240,
      )
    : 0;

  return (
    <View style={styles.fill} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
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

      {/* The touch surface under every control: pinch, tap, double tap. */}
      <View
        testID="camera-surface"
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => !reviewing}
        onResponderGrant={(e) => gestures.start(touches(e), Date.now())}
        onResponderMove={(e) => act(gestures.move(touches(e), Date.now()))}
        onResponderRelease={() => act(gestures.end(Date.now()))}
        onResponderTerminate={() => gestures.end(Number.MAX_SAFE_INTEGER)}
      />

      {grid && !reviewing ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="camera-grid">
          {[1, 2].map((i) => (
            <View
              key={`v${i}`}
              style={[styles.line, { left: `${(i * 100) / 3}%`, top: 0, bottom: 0, width: 1 }]}
            />
          ))}
          {[1, 2].map((i) => (
            <View
              key={`h${i}`}
              style={[styles.line, { top: `${(i * 100) / 3}%`, left: 0, right: 0, height: 1 }]}
            />
          ))}
        </View>
      ) : null}

      {focusAt && !reviewing ? (
        <>
          <Animated.View
            pointerEvents="none"
            testID="focus-ring"
            style={[
              styles.focus,
              {
                left: focusAt.x - RING / 2,
                top: focusAt.y - RING / 2,
                transform: [{ scale: ring }],
              },
            ]}
          />
          {can.exposure ? (
            <View
              testID="exposure"
              style={[
                styles.exposure,
                { top: sliderTop, height: SLIDER_H },
                side === 'right'
                  ? { left: Math.min(focusAt.x + RING / 2 + space.sm, box.width - CAM.touch) }
                  : { left: Math.max(focusAt.x - RING / 2 - space.sm - CAM.touch, 0) },
              ]}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={t('Brightness')}
              accessibilityValue={{ min: -3, max: 3, now: setup.exposure }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) =>
                setAskExposure(setup.exposure + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
              }
              onStartShouldSetResponder={() => true}
              onResponderGrant={(e) => {
                setFocusAt((f) => f && { ...f });
                setAskExposure(exposureAt(e.nativeEvent.locationY / SLIDER_H));
              }}
              onResponderMove={(e) =>
                setAskExposure(exposureAt(e.nativeEvent.locationY / SLIDER_H))
              }
            >
              <View pointerEvents="none" style={styles.track} />
              <View
                pointerEvents="none"
                style={[styles.thumb, { top: exposureFrac(setup.exposure) * (SLIDER_H - 28) }]}
              >
                <Icon name="brightness" size={18} color={MEDIA.onMedia} />
              </View>
            </View>
          ) : null}
        </>
      ) : null}

      {count ? (
        <View pointerEvents="none" style={styles.count}>
          <AppText variant="headline" tone="onMedia">
            {count}
          </AppText>
        </View>
      ) : null}

      {/* Top bar: close at the left, the toggles at the right (a clock while filming). */}
      <View
        pointerEvents="box-none"
        style={[
          styles.top,
          {
            top: insets.top + CAM.gap,
            left: insets.left + CAM.edge,
            right: insets.right + CAM.edge,
          },
        ]}
      >
        <RoundButton name="close" label={t('Close camera')} onPress={p.onClose} />
        {filming ? (
          <View style={styles.clock} testID="rec-clock" accessibilityLiveRegion="polite">
            <View style={styles.dot} />
            <AppText
              variant="label"
              tone="onMedia"
              accessibilityLabel={t('Recording {time}', { time: clock(since) })}
            >
              {clock(since)}
            </AppText>
          </View>
        ) : null}
        {toggles ? (
          <View style={styles.toggles}>
            <RoundButton
              name={FLASH_ICON[setup.flash]}
              label={flashLabel(setup.flash)}
              onPress={() => void changeAskCamera({ flash: nextFlash(setup.flash) })}
            />
            <RoundButton
              name="timer"
              selected={setup.timer > 0}
              label={
                setup.timer ? t('Self-timer {n} seconds', { n: setup.timer }) : t('Self-timer off')
              }
              onPress={() => void changeAskCamera({ timer: nextTimer(setup.timer) })}
            />
            {setup.facing === 'back' && can.torch ? (
              <RoundButton
                name="torch"
                role="switch"
                selected={setup.torch}
                label={t('Light')}
                onPress={() => void changeAskCamera({ torch: !setup.torch })}
              />
            ) : null}
            <RoundButton
              name="grid"
              role="switch"
              selected={grid}
              label={t('Grid lines')}
              onPress={() => {
                gridWanted = !grid;
                setGrid(!grid);
              }}
            />
          </View>
        ) : null}
      </View>

      {/* Bottom: zoom pill, modes row, shutter row. */}
      {reviewing ? (
        // The photo sits above a solid bar, never under the buttons.
        <View style={[StyleSheet.absoluteFill, styles.review]} testID="review">
          <View style={{ height: insets.top + CAM.gap + CAM.touch + CAM.gap }} />
          <Image
            source={{ uri: `file://${p.review}` }}
            style={styles.reviewImage}
            resizeMode="contain"
            accessibilityLabel={t('The photo you took')}
          />
          <View
            testID="review-bar"
            style={[
              styles.reviewBar,
              {
                paddingBottom: insets.bottom + CAM.edge,
                paddingLeft: CAM.edge + insets.left,
                paddingRight: CAM.edge + insets.right,
              },
            ]}
          >
            <Tappable
              feedback="dim"
              hitSlop={0}
              style={[styles.reviewButton, styles.retake]}
              onPress={p.onRetake}
              accessibilityRole="button"
              accessibilityLabel={t('Retake')}
            >
              <Icon name="retry" size={22} color={MEDIA.onMedia} />
              <AppText variant="label" tone="onMedia">
                {t('Retake')}
              </AppText>
            </Tappable>
            <Tappable
              feedback="dim"
              hitSlop={0}
              style={[styles.reviewButton, styles.useButton]}
              onPress={p.onUse}
              accessibilityRole="button"
              accessibilityLabel={t('Use photo')}
            >
              <Icon name="check" size={22} color={MEDIA.onPrimary} />
              <AppText variant="label" style={{ color: MEDIA.onPrimary }}>
                {t('Use photo')}
              </AppText>
            </Tappable>
          </View>
        </View>
      ) : (
        <View
          pointerEvents="box-none"
          style={[
            styles.bottom,
            { paddingBottom: insets.bottom + CAM.edge, paddingHorizontal: CAM.edge + insets.left },
          ]}
        >
          {!filming && pills.length ? (
            <View style={styles.pill} testID="zoom-pill">
              {pills.map((s) => (
                <Tappable
                  key={s.key}
                  feedback="dim"
                  hitSlop={0}
                  style={styles.stop}
                  onPress={() => void changeAskCamera({ lens: s.lens, zoom: s.zoom })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: s.on }}
                  accessibilityLabel={pillLabel(s)}
                >
                  <View style={[styles.stopDot, s.on && styles.stopOn]}>
                    <AppText variant="caption" tone="onMedia">
                      {s.label}
                    </AppText>
                  </View>
                </Tappable>
              ))}
            </View>
          ) : null}
          {filming ? null : (
            <View
              style={styles.modes}
              testID="modes"
              onTouchStart={(e) => (swipe.current = e.nativeEvent.pageX)}
              onTouchEnd={(e) => {
                const from = swipe.current;
                swipe.current = null;
                if (from === null) return;
                const next = swipeMode(setup.shot, e.nativeEvent.pageX - from);
                if (next !== setup.shot) setAskShot(next);
              }}
            >
              {MODES.map((m) => (
                <Tappable
                  key={m}
                  feedback="dim"
                  hitSlop={0}
                  style={styles.mode}
                  onPress={() => setAskShot(m)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: setup.shot === m }}
                  accessibilityLabel={m === 'photo' ? t('Photo mode') : t('Video mode')}
                >
                  <AppText
                    variant="label"
                    tone="onMedia"
                    style={setup.shot === m ? styles.modeOn : styles.modeOff}
                  >
                    {m === 'photo' ? t('Photo') : t('Video')}
                  </AppText>
                </Tappable>
              ))}
            </View>
          )}
          <View style={styles.shutterRow} testID="shutter-row">
            <View style={[styles.slot, styles.slotLeft]}>
              {filming ? null : (
                <Tappable
                  feedback="dim"
                  hitSlop={0}
                  style={styles.gallery}
                  onPress={p.onGallery}
                  accessibilityRole="button"
                  accessibilityLabel={t('Choose from the gallery')}
                >
                  <Icon name="gallery" size={24} color={MEDIA.onMedia} />
                </Tappable>
              )}
            </View>
            <Tappable
              feedback="dim"
              hitSlop={0}
              testID="shutter"
              style={styles.shutterRing}
              onPress={p.onShutter}
              onLongPress={filming ? undefined : p.onShutterHold}
              onPressOut={p.onShutterRelease}
              accessibilityRole="button"
              accessibilityLabel={
                filming ? t('Stop filming') : video ? t('Start filming') : t('Take photo')
              }
              accessibilityHint={
                video
                  ? undefined
                  : t(
                      'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.',
                    )
              }
            >
              <View
                style={[
                  styles.shutterCore,
                  video && styles.shutterVideo,
                  filming && styles.shutterStop,
                  p.capturing && styles.shutterHeld,
                ]}
              />
            </Tappable>
            <View style={[styles.slot, styles.slotRight]}>
              {filming ? null : (
                <RoundButton
                  name="flipCamera"
                  size={26}
                  label={
                    setup.facing === 'back' ? t('Use the front camera') : t('Use the back camera')
                  }
                  onPress={() => void changeAskCamera({ lens: 'flip' })}
                />
              )}
            </View>
          </View>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: MEDIA.media },
  line: { position: 'absolute', backgroundColor: `${MEDIA.onMedia}59` },
  focus: {
    position: 'absolute',
    width: RING,
    height: RING,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: MEDIA.warning,
  },
  exposure: { position: 'absolute', width: CAM.touch, alignItems: 'center' },
  track: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    borderRadius: 1,
    backgroundColor: `${MEDIA.onMedia}99`,
  },
  thumb: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MEDIA.mediaScrim,
  },
  count: { ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center' },
  top: {
    position: 'absolute',
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggles: { flexDirection: 'row', gap: space.md },
  round: {
    backgroundColor: MEDIA.mediaScrim,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: `${MEDIA.onMedia}33`,
  },
  clock: {
    position: 'absolute',
    alignSelf: 'center',
    left: '50%',
    marginLeft: -40,
    width: 80,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: MEDIA.mediaScrim,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: MEDIA.recording },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: CAM.gap },
  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    height: CAM.pillH,
    alignItems: 'center',
    paddingHorizontal: space.xs,
    borderRadius: radius.full,
    backgroundColor: MEDIA.mediaScrim,
  },
  stop: { minWidth: CAM.touch, height: CAM.touch, alignItems: 'center', justifyContent: 'center' },
  stopDot: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: space.xs,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopOn: { backgroundColor: `${MEDIA.onMedia}47` },
  modes: {
    height: CAM.modesH,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: space.sm,
  },
  mode: { minWidth: 72, height: CAM.touch, alignItems: 'center', justifyContent: 'center' },
  modeOn: { opacity: 1 },
  modeOff: { opacity: 0.65 },
  shutterRow: {
    height: CAM.shutter,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slot: { flex: 1, justifyContent: 'center' },
  slotLeft: { alignItems: 'flex-start' },
  slotRight: { alignItems: 'flex-end' },
  gallery: {
    width: CAM.side,
    height: CAM.side,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MEDIA.mediaScrim,
    borderWidth: 1,
    borderColor: `${MEDIA.onMedia}80`,
  },
  shutterRing: {
    width: CAM.shutter,
    height: CAM.shutter,
    borderRadius: CAM.shutter / 2,
    borderWidth: 4,
    borderColor: MEDIA.onMedia,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCore: {
    width: CAM.shutter - 20,
    height: CAM.shutter - 20,
    borderRadius: (CAM.shutter - 20) / 2,
    backgroundColor: MEDIA.onMedia,
  },
  shutterVideo: { backgroundColor: MEDIA.recording },
  shutterStop: { width: 28, height: 28, borderRadius: 6, backgroundColor: MEDIA.recording },
  shutterHeld: { backgroundColor: MEDIA.recording },
  review: { backgroundColor: MEDIA.media },
  reviewImage: { flex: 1 },
  reviewBar: {
    flexDirection: 'row',
    gap: space.md,
    paddingTop: space.lg,
    backgroundColor: MEDIA.media,
  },
  reviewButton: {
    flex: 1,
    height: 52,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  retake: { borderWidth: 1.5, borderColor: MEDIA.onMedia },
  useButton: { backgroundColor: MEDIA.primary },
});
