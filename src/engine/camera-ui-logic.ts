/**
 * The camera screen's own logic, pure: the gestures on the preview (tap to focus, double tap to
 * flip, two-finger zoom), the zoom pill, the modes row, the recording clock and the exposure
 * slider's mapping. Tested in __tests__/camera-ui-test.ts. The state is ask-camera.ts; the look
 * is features/ask/AskCameraView.tsx.
 */
import {
  type CameraAbilities,
  type CameraSetup,
  EXPOSURE_STEPS,
  type Lens,
  type ShotKind,
  zoomLabel,
} from './ask-camera-logic';

/** Two taps this close in time and place are a double tap. */
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_PX = 48;
/** A touch that lasts longer than this, or moves further, is not a tap. */
export const TAP_MAX_MS = 400;
export const TAP_SLOP_PX = 12;
/** Zoom changes reach the camera at most this often while fingers move. */
export const ZOOM_EVERY_MS = 33;
/** How much of the way to the fingers' zoom each update goes (smooths a jittery pinch). */
export const ZOOM_EASE = 0.5;

export type Pt = { x: number; y: number };
export type Touch = { x: number; y: number };

export type GestureOut =
  { kind: 'focus'; at: Pt } | { kind: 'flip' } | { kind: 'zoom'; zoom: number } | null;

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Turns the raw touches on the preview into camera actions. One finger that lands and lifts is a
 * tap (focus there); a second tap close to the first is a double tap (flip); two fingers moving
 * apart or together zoom, from the zoom they started at, kept inside what the lens does.
 */
export class PreviewGestures {
  private down: { at: Pt; t: number; moved: boolean } | null = null;
  private lastTap: { at: Pt; t: number } | null = null;
  private pinch: { zoom: number; gap: number; shown: number; sent: number } | null = null;
  private zoomed = false;

  constructor(
    private readonly can: () => CameraAbilities,
    private readonly zoomNow: () => number,
    private readonly clamp: (z: number, can: CameraAbilities) => number,
  ) {}

  start(touches: Touch[], t: number) {
    if (touches.length >= 2) return;
    this.zoomed = false;
    this.down = { at: { ...touches[0] }, t, moved: false };
  }

  move(touches: Touch[], t: number): GestureOut {
    if (touches.length >= 2) {
      this.down = null;
      const g = dist(touches[0], touches[1]);
      if (!(g > 0)) return null;
      if (!this.pinch) {
        const z = this.zoomNow();
        this.pinch = { zoom: z, gap: g, shown: z, sent: -Infinity };
        return null;
      }
      const want = this.clamp(this.pinch.zoom * (g / this.pinch.gap), this.can());
      // Ease toward the fingers, so one noisy reading does not jump the picture.
      this.pinch.shown += (want - this.pinch.shown) * ZOOM_EASE;
      if (Math.abs(want - this.pinch.shown) < 0.02) this.pinch.shown = want;
      if (t - this.pinch.sent < ZOOM_EVERY_MS) return null;
      this.pinch.sent = t;
      this.zoomed = true;
      return { kind: 'zoom', zoom: this.clamp(this.pinch.shown, this.can()) };
    }
    if (this.down && !this.down.moved && dist(this.down.at, touches[0]) > TAP_SLOP_PX)
      this.down.moved = true;
    return null;
  }

  end(t: number): GestureOut {
    this.pinch = null;
    const d = this.down;
    this.down = null;
    if (!d || d.moved || this.zoomed || t - d.t > TAP_MAX_MS) return null;
    const prev = this.lastTap;
    if (prev && t - prev.t <= DOUBLE_TAP_MS && dist(prev.at, d.at) <= DOUBLE_TAP_PX) {
      this.lastTap = null;
      return { kind: 'flip' };
    }
    this.lastTap = { at: d.at, t };
    return { kind: 'focus', at: d.at };
  }
}

/** One button of the zoom pill. */
export type Pill = {
  key: string;
  /** "0.5×", "1×", "2×", or the live zoom while it sits between. */
  label: string;
  lens: Lens;
  zoom: number;
  on: boolean;
  /** Where on the zoom scale it sits (for the order). */
  factor: number;
};

/** The look of a lens on the scale people know: the ultra-wide is 0.5×, the telephoto 3×. */
const LENS_FACTOR: Record<Lens, number> = { wide: 0.5, main: 1, tele: 3 };

/**
 * The zoom pill above the shutter: 0.5×, 1× and 2× (or the telephoto) where the phone has them,
 * in order. The one in use is lit; pinched in between, it shows the live number. Empty for the
 * front camera and for a phone that has only one choice.
 */
export function zoomPill(setup: CameraSetup, can: CameraAbilities): Pill[] {
  if (setup.facing === 'front') return [];
  const pills: Pill[] = [];
  if (can.lenses.includes('wide'))
    pills.push({
      key: 'wide',
      label: '0.5×',
      lens: 'wide',
      zoom: 1,
      on: false,
      factor: LENS_FACTOR.wide,
    });
  pills.push({ key: 'main', label: '1×', lens: 'main', zoom: 1, on: false, factor: 1 });
  if (can.lenses.includes('tele'))
    pills.push({
      key: 'tele',
      label: '3×',
      lens: 'tele',
      zoom: 1,
      on: false,
      factor: LENS_FACTOR.tele,
    });
  else if (can.maxZoom >= 2)
    pills.push({ key: 'x2', label: '2×', lens: 'main', zoom: 2, on: false, factor: 2 });
  if (pills.length < 2) {
    // One lens and no zoom range (yet): still a "1×" so zoom is there to find; it lights up and
    // shows the zoom as soon as the camera reports more.
    return [
      {
        key: 'x1',
        label: zoomLabel(setup.zoom),
        lens: 'main',
        zoom: 1,
        on: true,
        factor: 1,
      },
    ];
  }
  // Which one is in use: the one for this lens and zoom, else the nearest below it.
  const now = LENS_FACTOR[setup.lens] * setup.zoom;
  let use = 0;
  pills.forEach((p, i) => {
    if (p.factor <= now + 0.05) use = i;
  });
  return pills.map((p, i) => {
    if (i !== use) return p;
    const exact = Math.abs(p.factor - now) < 0.05;
    return { ...p, on: true, label: exact ? p.label : zoomLabel(now) };
  });
}

/** The modes row, left to right. */
export const MODES: readonly ShotKind[] = ['photo', 'video'];

/** The mode a horizontal swipe on the modes row leads to: left goes on, right goes back. */
export function swipeMode(cur: ShotKind, dx: number): ShotKind {
  if (Math.abs(dx) < 24) return cur;
  const i = MODES.indexOf(cur) + (dx < 0 ? 1 : -1);
  return MODES[Math.min(MODES.length - 1, Math.max(0, i))];
}

/** "0:07", "1:02": the clock while filming. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The brightness slider: 0 (top, brightest) to 1 (bottom) for the steps -3..3, and back. */
export function exposureAt(frac: number): number {
  const f = Math.min(1, Math.max(0, frac));
  return Math.round((0.5 - f) * 2 * EXPOSURE_STEPS) || 0;
}
export function exposureFrac(step: number): number {
  return 0.5 - Math.min(EXPOSURE_STEPS, Math.max(-EXPOSURE_STEPS, step)) / (2 * EXPOSURE_STEPS);
}

/** A rectangle on screen, for the layout checks. */
export type Box = { x: number; y: number; width: number; height: number };

/** Whether two boxes share any area (touching edges do not count). */
export function overlaps(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width - 0.5 &&
    b.x < a.x + a.width - 0.5 &&
    a.y < b.y + b.height - 0.5 &&
    b.y < a.y + a.height - 0.5
  );
}

/** Where the focus ring and its brightness slider go: the slider beside the ring, kept on screen. */
export function exposurePlace(at: Pt, width: number): { side: 'left' | 'right' } {
  return { side: at.x + 28 + 8 + 48 > width ? 'left' : 'right' };
}

/** Sizes (dp) the camera screen is built from, so the layout can be checked without a phone. */
export const CAM = {
  touch: 48,
  gap: 12,
  edge: 16,
  pillH: 48,
  modesH: 40,
  shutter: 80,
  side: 56,
} as const;

export type Insets = { top: number; bottom: number; left: number; right: number };

/**
 * Where each control sits on a screen of [width] x [height] with [insets]: the top bar (close at
 * the left, [toggles] icon buttons at the right) and, up from the bottom, the shutter row (gallery,
 * shutter, flip), the modes row and the zoom pill. The view uses the same sizes, so this is what
 * the layout test holds to "nothing overlaps, every target is 48 dp, everything is inside the
 * safe area".
 */
export function cameraBoxes(width: number, height: number, insets: Insets, toggles: number) {
  const l = insets.left + CAM.edge;
  const r = width - insets.right - CAM.edge;
  const top = insets.top + CAM.gap;
  const close: Box = { x: l, y: top, width: CAM.touch, height: CAM.touch };
  const right: Box[] = [];
  for (let i = 0; i < toggles; i++)
    right.push({
      x: r - (i + 1) * CAM.touch - i * CAM.gap,
      y: top,
      width: CAM.touch,
      height: CAM.touch,
    });
  const rowY = height - insets.bottom - CAM.edge - CAM.shutter;
  const shutter: Box = {
    x: (width - CAM.shutter) / 2,
    y: rowY,
    width: CAM.shutter,
    height: CAM.shutter,
  };
  const gallery: Box = {
    x: l,
    y: rowY + (CAM.shutter - CAM.side) / 2,
    width: CAM.side,
    height: CAM.side,
  };
  const flip: Box = { ...gallery, x: r - CAM.side };
  const modes: Box = {
    x: l,
    y: rowY - CAM.gap - CAM.modesH,
    width: r - l,
    height: CAM.modesH,
  };
  const pill: Box = { x: l, y: modes.y - CAM.gap - CAM.pillH, width: r - l, height: CAM.pillH };
  return { close, right, shutter, gallery, flip, modes, pill };
}
