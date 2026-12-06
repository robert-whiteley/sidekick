/**
 * Charts (src/files/chart.ts): a table read as labels and series, round axis steps, and the
 * plain shapes the phone paints.
 */
import { writeFileSync } from 'fs';

import {
  chartFromRows,
  chartPicture,
  drawable,
  niceTicks,
  pieSlices,
  tickText,
  valueText,
} from '@/files/chart';
import type { DrawOp } from '@/files/draw-ops';

const SALES = [
  ['Month', 'North', 'South'],
  ['Jan', '1,200', '900'],
  ['Feb', '1,500', '1,100'],
  ['Mar', '900', '1,300'],
];
const texts = (ops: DrawOp[]) => ops.flatMap((o) => (o.t === 'text' ? [o.text] : []));
const of = <T extends DrawOp['t']>(ops: DrawOp[], t: T) =>
  ops.filter((o): o is Extract<DrawOp, { t: T }> => o.t === t);

describe('reading the table', () => {
  it('labels from the first column, a series for each column of numbers', () => {
    expect(chartFromRows(SALES, 'bar', 'Sales')).toEqual({
      kind: 'bar',
      title: 'Sales',
      labels: ['Jan', 'Feb', 'Mar'],
      series: [
        { name: 'North', values: [1200, 900 + 600, 900] },
        { name: 'South', values: [900, 1100, 1300] },
      ],
    });
  });

  it('no header, cells already numbers, a column of words skipped, gaps kept as gaps', () => {
    const spec = chartFromRows(
      [
        ['Red', 'warm', 3],
        ['Blue', 'cold', null],
        ['Green', 'cold', 5.5],
      ],
      'line',
    )!;
    expect(spec.labels).toEqual(['Red', 'Blue', 'Green']);
    expect(spec.series).toEqual([{ name: '', values: [3, null, 5.5] }]);
  });

  it('points: two columns of numbers are x and y; a year column is still a label for bars', () => {
    const rows = [
      ['Height', 'Weight'],
      [150, 52],
      [171, 70],
      [183, 81],
    ];
    const s = chartFromRows(rows, 'scatter')!;
    expect(s.xs).toEqual([150, 171, 183]);
    expect(s.xName).toBe('Height');
    expect(s.series).toEqual([{ name: 'Weight', values: [52, 70, 81] }]);
    const b = chartFromRows(rows, 'bar')!;
    expect(b.labels).toEqual(['150', '171', '183']);
    expect(b.series.map((x) => x.name)).toEqual(['Weight']);
  });

  it('nothing to draw: no numbers, or a pie of nothing above zero', () => {
    expect(
      chartFromRows(
        [
          ['a', 'b'],
          ['c', 'd'],
        ],
        'bar',
      ),
    ).toBeNull();
    expect(chartFromRows([], 'bar')).toBeNull();
    expect(
      drawable(
        chartFromRows(
          [
            ['a', 0],
            ['b', -2],
          ],
          'pie',
        )!,
      ),
    ).toBe(false);
    expect(
      drawable(
        chartFromRows(
          [
            ['a', 0],
            ['b', -2],
          ],
          'bar',
        )!,
      ),
    ).toBe(true);
  });
});

describe('scales and numbers', () => {
  it('round steps that cover the values', () => {
    expect(niceTicks(0, 1500)).toEqual([0, 500, 1000, 1500]);
    expect(niceTicks(0, 87)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(-3, 7)).toEqual([-4, -2, 0, 2, 4, 6, 8]);
    expect(niceTicks(0, 0.42)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5]);
    expect(niceTicks(5, 5)).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it('numbers as written on the chart', () => {
    expect(tickText(1500, 500)).toBe('1,500');
    expect(tickText(0.3, 0.1)).toBe('0.3');
    expect(tickText(-2500000, 500000)).toBe('-2,500,000');
    expect(tickText(2.5, 2.5)).toBe('2.5');
    expect(valueText(1234.56)).toBe('1,235');
    expect(valueText(300.5)).toBe('300.5');
    expect(valueText(12.34)).toBe('12.34');
    expect(valueText(12.5)).toBe('12.5');
    expect(valueText(0.256)).toBe('0.26');
    expect(valueText(7)).toBe('7');
  });

  it('a pie: largest first, small slices together, nothing below zero', () => {
    const rows = Array.from({ length: 12 }, (_, i) => [`s${i}`, i - 1] as [string, number]);
    const slices = pieSlices(chartFromRows(rows, 'pie')!);
    expect(slices).toHaveLength(8);
    expect(slices[0]).toEqual({ label: 's11', value: 10 });
    expect(slices[7]).toEqual({ label: 'Other', value: 1 + 2 + 3 });
  });
});

describe('the picture', () => {
  it('bars: one for each value, standing on zero, inside the picture', () => {
    const p = chartPicture(chartFromRows(SALES, 'bar', 'Sales by month')!);
    const bars = of(p.ops, 'rect').filter((r) => r.h > 30);
    expect(bars).toHaveLength(6);
    const feet = new Set(bars.map((b) => Math.round(b.y + b.h)));
    expect(feet.size).toBe(1);
    // Heights are in proportion to the numbers.
    expect(bars[0].h / bars[2].h).toBeCloseTo(1200 / 900, 5);
    for (const b of bars) {
      expect(b.x).toBeGreaterThan(0);
      expect(b.x + b.w).toBeLessThan(p.width);
      expect(b.y).toBeGreaterThan(0);
    }
    expect(texts(p.ops)).toEqual(
      expect.arrayContaining(['Sales by month', 'North', 'South', 'Jan', 'Feb', 'Mar', '1,500']),
    );
  });

  it('a few bars carry their value; negative ones hang below the zero line', () => {
    const p = chartPicture(
      chartFromRows(
        [
          ['a', 4],
          ['b', -2],
        ],
        'bar',
      )!,
    );
    const [up, down] = of(p.ops, 'rect');
    expect(Math.round(up.y + up.h)).toBe(Math.round(down.y));
    expect(texts(p.ops)).toEqual(expect.arrayContaining(['4', '-2']));
  });

  it('a line for each series, with its points; a gap leaves the point out', () => {
    const p = chartPicture(chartFromRows([...SALES, ['Apr', '', '700']], 'line')!);
    const lines = of(p.ops, 'line').filter((l) => l.width === 4);
    expect(lines.map((l) => l.pts.length / 2)).toEqual([3, 4]);
    expect(of(p.ops, 'circle')).toHaveLength(7);
  });

  it('a pie: slices go all the way round, the key says value and share', () => {
    const p = chartPicture(
      chartFromRows(
        [
          ['Rent', 600],
          ['Food', 300],
          ['Fun', 100],
        ],
        'pie',
        'Budget',
      )!,
    );
    const arcs = of(p.ops, 'arc');
    expect(arcs.map((a) => [a.from, a.to])).toEqual([
      [0, 216],
      [216, 324],
      [324, 360],
    ]);
    expect(texts(p.ops)).toEqual([
      'Budget',
      'Rent: 600 (60%)',
      'Food: 300 (30%)',
      'Fun: 100 (10%)',
    ]);
  });

  it('points on two number axes', () => {
    const p = chartPicture(
      chartFromRows(
        [
          ['Height', 'Weight'],
          [150, 52],
          [171, 70],
          [183, 81],
        ],
        'scatter',
      )!,
    );
    const dots = of(p.ops, 'circle');
    expect(dots).toHaveLength(3);
    expect(dots[0].cx).toBeLessThan(dots[1].cx);
    expect(dots[0].cy).toBeGreaterThan(dots[2].cy);
    expect(texts(p.ops)).toEqual(expect.arrayContaining(['Height', 'Weight', '150', '180']));
  });

  it('many long labels: turned, and only as many as fit', () => {
    const rows = Array.from({ length: 120 }, (_, i) => [`Customer number ${i}`, i]);
    const p = chartPicture(chartFromRows(rows, 'bar')!);
    const labels = of(p.ops, 'text').filter((t) => t.rotate);
    expect(labels.length).toBeGreaterThan(10);
    expect(labels.length).toBeLessThan(45);
    expect(of(p.ops, 'rect')).toHaveLength(120);
  });

  it('every number in the picture is finite', () => {
    const cases = [
      chartFromRows(SALES, 'bar')!,
      chartFromRows(SALES, 'line')!,
      chartFromRows(SALES, 'pie')!,
      chartFromRows(SALES, 'scatter')!,
      chartFromRows(SALES, 'bar', 'Sales by month')!,
      chartFromRows(SALES, 'line', 'Sales by month')!,
      chartFromRows(
        Array.from({ length: 40 }, (_, i) => [`Customer number ${i}`, (i * 37) % 23, i - 9]),
        'bar',
      )!,
      chartFromRows(
        [
          ['Rent', 600],
          ['Food', 300.5],
          ['Fun', 100],
          ['東京の家賃', 80],
        ],
        'pie',
        'Budget',
      )!,
      chartFromRows(
        Array.from({ length: 30 }, (_, i) => [1990 + i, 10200 + ((i * 7919) % 900), 150 + i]),
        'line',
        'Rainfall',
      )!,
      chartFromRows(
        [
          ['Height', 'Weight'],
          ...Array.from({ length: 50 }, (_, i) => [150 + ((i * 13) % 45), 50 + ((i * 7) % 40)]),
        ],
        'scatter',
        'People',
      )!,
      chartFromRows([['only', 5]], 'bar')!,
      chartFromRows([['only', 5]], 'line')!,
      chartFromRows([['only', 5]], 'pie')!,
      chartFromRows([[1, 5]], 'scatter')!,
      chartFromRows(
        [
          ['a', 0],
          ['b', 0],
        ],
        'bar',
      )!,
    ];
    const out: Record<string, unknown> = {};
    cases.forEach((c, i) => {
      const p = chartPicture(c);
      out[`c${i}-${c.kind}`] = p;
      for (const o of p.ops)
        for (const v of Object.values(o).flat())
          if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
    });
    if (process.env.CHART_OUT) writeFileSync(process.env.CHART_OUT, JSON.stringify(out));
  });
});
