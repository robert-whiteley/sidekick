/**
 * Plain shapes a picture is drawn from. Code decides what to draw (chart.ts); the phone paints
 * them on white with its own fonts (the native module's drawPicture: Draw.kt, Draw.swift), so
 * text in any script shows. Coordinates are pixels from the top left; colours are #rrggbb.
 */
export type DrawOp =
  | { t: 'rect'; x: number; y: number; w: number; h: number; fill: string }
  /** A run of joined lines: x, y, x, y… */
  | { t: 'line'; pts: number[]; stroke: string; width: number }
  /** A filled shape: x, y, x, y… */
  | { t: 'poly'; pts: number[]; fill: string }
  /** A pie slice: angles in degrees, clockwise from 12 o'clock. */
  | { t: 'arc'; cx: number; cy: number; r: number; from: number; to: number; fill: string }
  | { t: 'circle'; cx: number; cy: number; r: number; fill: string }
  /** [y] is the text's baseline; [rotate] turns it clockwise around (x, y), in degrees. */
  | {
      t: 'text';
      x: number;
      y: number;
      text: string;
      size: number;
      fill: string;
      align?: 'left' | 'center' | 'right';
      bold?: boolean;
      rotate?: number;
    };

export type Picture = { width: number; height: number; ops: DrawOp[] };
