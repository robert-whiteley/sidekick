/**
 * A chart from a table of numbers: bars, lines, a pie or points. Pure: it reads the table
 * (labels in the first column, numbers in the others), works out the scales and returns plain
 * shapes (draw-ops.ts) for the phone to paint. The numbers come from a sheet worked out in code
 * (sheet-query.ts) or from a table in the chat; nothing here is asked of the model.
 */
import type { DrawOp, Picture } from './draw-ops';
import { formatValue, parseNumber, type Scalar } from './sheet';

export const CHART_KINDS = ['bar', 'line', 'pie', 'scatter'] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

export type ChartSpec = {
  kind: ChartKind;
  title?: string;
  /** One label for each value (the first column). Scatter: the x values as text. */
  labels: string[];
  series: { name: string; values: (number | null)[] }[];
  /** Scatter only: the x of each point, and what x is. */
  xs?: number[];
  xName?: string;
};

/** Colours that stay apart for colour-blind eyes (Okabe and Ito's set). */
const COLOURS = ['#0072B2', '#E69F00', '#009E73', '#D55E00', '#CC79A7', '#56B4E9', '#999999'];
const INK = '#222222';
const SOFT = '#666666';
const GRID = '#DDDDDD';
/** A pie shows this many slices; smaller ones are added together as the last. */
const PIE_SLICES = 8;
/** More bars or points than this are not a chart anyone can read: the first ones are drawn. */
export const MAX_POINTS = 400;

const num = (v: Scalar | string | undefined): number | null => {
  const x = typeof v === 'string' ? parseNumber(v.trim(), false) : v;
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
};

const text = (v: Scalar | string | undefined): string =>
  v == null ? '' : typeof v === 'string' ? v.trim() : formatValue(v);

/**
 * The chart of a table. The first row is the header when its cells after the first are not
 * numbers; a column is a series when most of its cells are numbers. Null when the table holds
 * no column of numbers (nothing to draw).
 */
export function chartFromRows(
  rows: (Scalar | string)[][],
  kind: ChartKind,
  title?: string,
): ChartSpec | null {
  const filled = rows.filter((r) => r.some((c) => text(c) !== '' || num(c) != null));
  if (!filled.length) return null;
  const width = Math.max(...filled.map((r) => r.length));
  const headed = filled.length > 1 && filled[0].slice(1).every((c) => num(c) == null);
  const head = headed ? filled[0].map(text) : [];
  const body = (headed ? filled.slice(1) : filled).slice(0, MAX_POINTS);
  const numeric = (c: number) => {
    const n = body.filter((r) => num(r[c]) != null).length;
    return n > 0 && n >= body.length / 2;
  };
  const cols = Array.from({ length: width }, (_, c) => c);
  const firstIsLabel = width === 1 ? false : !numeric(0) || kind !== 'scatter';
  const valueCols = cols.filter((c) => (firstIsLabel ? c > 0 : true) && numeric(c));
  if (!valueCols.length) return null;
  const name = (c: number) => head[c] || '';
  if (kind === 'scatter') {
    // Points need two columns of numbers: x then y. With one, the row's place is its x.
    const [xc, ...ys] = valueCols.length > 1 ? valueCols : [-1, ...valueCols];
    const xs = body.map((r, i) => (xc < 0 ? i + 1 : (num(r[xc]) ?? NaN)));
    const keep = body.map((_, i) => Number.isFinite(xs[i]));
    return {
      kind,
      title,
      labels: xs.filter((_, i) => keep[i]).map(String),
      xs: xs.filter((_, i) => keep[i]),
      xName: xc < 0 ? '' : name(xc),
      series: ys.map((c) => ({
        name: name(c),
        values: body.filter((_, i) => keep[i]).map((r) => num(r[c])),
      })),
    };
  }
  const labels = body.map((r, i) => (firstIsLabel ? text(r[0]) : '') || String(i + 1));
  return {
    kind,
    title,
    labels,
    series: valueCols.map((c) => ({ name: name(c), values: body.map((r) => num(r[c])) })),
  };
}

/** Round steps for an axis: 1, 2, 2.5 or 5 times a power of ten, about [want] of them. */
export function niceTicks(min: number, max: number, want = 5): number[] {
  if (!(max > min)) {
    const pad = Math.abs(min) || 1;
    [min, max] = [min - pad, max + pad];
  }
  const raw = (max - min) / want;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const first = Math.floor(min / step + 1e-9) * step;
  const ticks: number[] = [];
  for (let v = first; v < max + step - step * 1e-9; v += step) ticks.push(+v.toPrecision(12));
  return ticks;
}

/** A number on an axis: thousands apart, and only the decimals its step needs. */
export function tickText(v: number, step = 1): string {
  const decimals = Math.min(6, (String(+Math.abs(step).toPrecision(6)).split('.')[1] ?? '').length);
  const [whole, part] = Math.abs(v).toFixed(decimals).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return `${v < 0 ? '-' : ''}${grouped}${part ? `.${part}` : ''}`;
}

/** A value written by a bar or slice: as short as it can be without losing what matters. */
export function valueText(v: number): string {
  const a = Math.abs(v);
  const step = a >= 1000 || Number.isInteger(v) ? 1 : a >= 100 ? 0.1 : 0.01;
  const written = tickText(Math.round(v / step) * step, step);
  return written.includes('.') ? written.replace(/\.?0+$/, '') : written;
}

/** About how wide the phone will draw [s] at [size] (letters differ; wide scripts count double). */
const widthOf = (s: string, size: number) =>
  [...s].reduce((w, ch) => w + ((ch.codePointAt(0) ?? 0) > 0x2e7f ? 1 : 0.56), 0) * size;

const clip = (s: string, max: number) => {
  const chars = [...s];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : s;
};

/** A pie's slices: values above zero, the largest first; the small ones together as "Other". */
export function pieSlices(spec: ChartSpec): { label: string; value: number }[] {
  const values = spec.series[0]?.values ?? [];
  const all = spec.labels
    .map((label, i) => ({ label, value: values[i] ?? 0 }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);
  if (all.length <= PIE_SLICES) return all;
  const rest = all.slice(PIE_SLICES - 1).reduce((t, s) => t + s.value, 0);
  return [...all.slice(0, PIE_SLICES - 1), { label: 'Other', value: rest }];
}

/** Whether there is anything to draw (a pie needs a value above zero). */
export function drawable(spec: ChartSpec): boolean {
  if (spec.kind === 'pie') return pieSlices(spec).length > 0;
  return spec.series.some((s) => s.values.some((v) => v != null));
}

function pie(spec: ChartSpec, W: number, H: number, top: number): DrawOp[] {
  const ops: DrawOp[] = [];
  const slices = pieSlices(spec);
  const total = slices.reduce((t, s) => t + s.value, 0);
  const r = Math.min((H - top - 50) / 2, W * 0.24);
  const cx = 60 + r;
  const cy = top + (H - top) / 2 - 10;
  let at = 0;
  slices.forEach((s, i) => {
    const to = i === slices.length - 1 ? 360 : at + (s.value / total) * 360;
    const fill = COLOURS[i % COLOURS.length];
    if (slices.length === 1) ops.push({ t: 'circle', cx, cy, r, fill });
    else ops.push({ t: 'arc', cx, cy, r, from: at, to, fill });
    at = to;
  });
  // The key: a square of the slice's colour, its name, its value and its share.
  const size = 26;
  const row = Math.min(54, (H - top - 40) / slices.length);
  const x = cx + r + 70;
  const y0 = cy - (row * (slices.length - 1)) / 2;
  const room = Math.floor((W - x - 60) / (size * 0.56));
  slices.forEach((s, i) => {
    const y = y0 + i * row;
    ops.push({ t: 'rect', x, y: y - 20, w: 24, h: 24, fill: COLOURS[i % COLOURS.length] });
    const share = `${valueText(s.value)} (${valueText((s.value / total) * 100)}%)`;
    const label = clip(s.label, Math.max(6, room - share.length - 3));
    ops.push({ t: 'text', x: x + 38, y, text: `${label}: ${share}`, size, fill: INK });
  });
  return ops;
}

/**
 * The picture of [spec]: title, axes with round steps, the bars, lines, points or slices, and a
 * key when there is more than one series.
 */
export function chartPicture(spec: ChartSpec, width = 1200, height = 800): Picture {
  const W = width;
  const H = height;
  const ops: DrawOp[] = [];
  let top = 36;
  if (spec.title?.trim()) {
    ops.push({
      t: 'text',
      x: W / 2,
      y: 58,
      text: clip(spec.title.trim(), 60),
      size: 36,
      fill: INK,
      align: 'center',
      bold: true,
    });
    top = 96;
  }
  if (spec.kind === 'pie') return { width: W, height: H, ops: [...ops, ...pie(spec, W, H, top)] };

  const series = spec.series.filter((s) => s.values.some((v) => v != null));
  const named = series.filter((s) => s.name);
  // The key, in one row under the title.
  if (series.length > 1 || (named.length === 1 && spec.kind !== 'scatter')) {
    let x = 90;
    series.forEach((s, i) => {
      const label = clip(s.name || `Series ${i + 1}`, 24);
      ops.push({ t: 'rect', x, y: top - 6, w: 22, h: 22, fill: COLOURS[i % COLOURS.length] });
      ops.push({ t: 'text', x: x + 30, y: top + 13, text: label, size: 24, fill: INK });
      x += 30 + widthOf(label, 24) + 36;
    });
    top += 44;
  }

  const values = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  const scatter = spec.kind === 'scatter';
  // Bars start at zero; lines and points show the values' own range when it is far from zero.
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const fromZero = spec.kind === 'bar' || (lo >= 0 && lo < (hi - lo) * 2);
  const ticks = niceTicks(fromZero ? Math.min(0, lo) : lo, fromZero ? Math.max(0, hi) : hi);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const tickLabels = ticks.map((t) => tickText(t, step));
  const size = 24;
  const right = W - 40;
  const n = spec.labels.length;
  const longest = Math.max(0, ...spec.labels.map((l) => widthOf(clip(l, 18), 22)));
  let left = 30 + Math.max(...tickLabels.map((t) => widthOf(t, size))) + 14;
  let band = (right - left) / Math.max(1, n);
  const turned = !scatter && longest > band - 8;
  if (turned) {
    // Turned labels reach left of their bar: room for the first one's.
    left = Math.max(left, Math.min(W * 0.3, longest * 0.8 + 12 - band / 2));
    band = (right - left) / Math.max(1, n);
  }
  const bottom =
    H - (turned ? Math.min(190, 40 + longest * 0.62) : scatter && spec.xName ? 96 : 64);
  const y = (v: number) => bottom - ((v - yMin) / (yMax - yMin)) * (bottom - top - 10);

  ticks.forEach((t, i) => {
    ops.push({ t: 'line', pts: [left, y(t), right, y(t)], stroke: GRID, width: 2 });
    ops.push({
      t: 'text',
      x: left - 12,
      y: y(t) + 8,
      text: tickLabels[i],
      size,
      fill: SOFT,
      align: 'right',
    });
  });

  let x: (i: number) => number;
  if (scatter) {
    const xs = spec.xs ?? [];
    const xt = niceTicks(Math.min(...xs), Math.max(...xs), 6);
    const xStep = xt.length > 1 ? xt[1] - xt[0] : 1;
    const [x0, x1] = [xt[0], xt[xt.length - 1]];
    const px = (v: number) => left + ((v - x0) / (x1 - x0)) * (right - left);
    x = (i) => px(xs[i]);
    for (const t of xt) {
      ops.push({ t: 'line', pts: [px(t), top, px(t), bottom], stroke: GRID, width: 2 });
      ops.push({
        t: 'text',
        x: px(t),
        y: bottom + 34,
        text: tickText(t, xStep),
        size,
        fill: SOFT,
        align: 'center',
      });
    }
    if (spec.xName)
      ops.push({
        t: 'text',
        x: (left + right) / 2,
        y: bottom + 74,
        text: clip(spec.xName, 40),
        size,
        fill: INK,
        align: 'center',
      });
    if (named.length === 1)
      ops.push({ t: 'text', x: left, y: top - 12, text: clip(named[0].name, 40), size, fill: INK });
  } else {
    x = (i) => left + band * (i + 0.5);
    // Labels under the axis: turned when they would run into each other, and only as many as fit.
    const every = Math.max(1, Math.ceil((turned ? 30 : 8) / Math.max(band, 1)));
    spec.labels.forEach((label, i) => {
      if (i % every) return;
      ops.push(
        turned
          ? {
              t: 'text',
              x: x(i) + 8,
              y: bottom + 26,
              text: clip(label, 18),
              size: 22,
              fill: SOFT,
              align: 'right',
              rotate: -38,
            }
          : {
              t: 'text',
              x: x(i),
              y: bottom + 34,
              text: clip(label, 18),
              size: 22,
              fill: SOFT,
              align: 'center',
            },
      );
    });
  }

  const zero = y(Math.max(yMin, Math.min(yMax, 0)));
  series.forEach((s, k) => {
    const fill = COLOURS[k % COLOURS.length];
    if (spec.kind === 'bar') {
      const w = Math.max(1, (band * 0.76) / series.length);
      s.values.forEach((v, i) => {
        if (v == null) return;
        const bx = x(i) - (w * series.length) / 2 + k * w;
        const by = y(v);
        ops.push({
          t: 'rect',
          x: bx + (series.length > 1 ? 1 : 0),
          y: Math.min(by, zero),
          w: Math.max(1, w - (series.length > 1 ? 2 : 0)),
          h: Math.max(1, Math.abs(zero - by)),
          fill,
        });
        // Few bars: each one's value, written at its end.
        if (series.length === 1 && n <= 12)
          ops.push({
            t: 'text',
            x: x(i),
            y: v >= 0 ? by - 10 : by + 28,
            text: valueText(v),
            size: 22,
            fill: INK,
            align: 'center',
          });
      });
      return;
    }
    const pts: number[] = [];
    s.values.forEach((v, i) => {
      if (v == null) return;
      pts.push(x(i), y(v));
    });
    if (spec.kind === 'line' && pts.length >= 4)
      ops.push({ t: 'line', pts, stroke: fill, width: 4 });
    if (scatter || pts.length <= 80)
      for (let i = 0; i + 1 < pts.length; i += 2)
        ops.push({ t: 'circle', cx: pts[i], cy: pts[i + 1], r: scatter ? 7 : 6, fill });
  });
  // The axis lines, over the bars' feet.
  ops.push({ t: 'line', pts: [left, top, left, bottom], stroke: INK, width: 2 });
  ops.push({ t: 'line', pts: [left, zero, right, zero], stroke: INK, width: 2 });
  return { width: W, height: H, ops };
}
