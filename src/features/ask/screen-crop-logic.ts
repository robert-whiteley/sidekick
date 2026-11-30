/**
 * The crop box drawn on a screenshot before asking about part of it (ScreenCrop.tsx): two
 * touched corners, as 0..1 of the picture, become the box PhotoEdit.kt's "rect" cut takes.
 * Pure; tested in __tests__/device-tools-test.ts.
 */
export type Box = { x: number; y: number; w: number; h: number };

/** A box smaller than this share of the picture (either way) is a slip, not a choice. */
export const MIN_BOX = 0.04;

/** The box between the corner first touched and the finger now, whichever way it was dragged. */
export function boxOf(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const x0 = clamp(Math.min(a.x, b.x));
  const y0 = clamp(Math.min(a.y, b.y));
  const x1 = clamp(Math.max(a.x, b.x));
  const y1 = clamp(Math.max(a.y, b.y));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Whether the box is big enough to cut out. */
export const usableBox = (b: Box | null): b is Box => !!b && b.w >= MIN_BOX && b.h >= MIN_BOX;
