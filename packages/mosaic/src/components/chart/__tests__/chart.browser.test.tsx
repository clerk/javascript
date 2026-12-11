import { cleanup, render, screen, within } from '@testing-library/react';
import type {} from '@vitest/browser-playwright';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cdp, page } from 'vitest/browser';

import { MosaicLocalizationContext, resolveLocalization } from '../../../localization';
import {
  type ActiveBar,
  BarChart,
  type BarChartHighlight,
  type BarChartProjection,
  type BarSelection,
  type ChartSeries,
  type ChartTooltipData,
} from '..';

type Row = { period: string; a: number; b: number; c: number };

const rows: Row[] = [
  { period: 'A', a: 10, b: 10, c: 10 },
  { period: 'B', a: 10, b: 10, c: 10 },
  { period: 'C', a: 10, b: 10, c: 10 },
];

const series: ChartSeries<Row>[] = [
  { key: 'a', label: 'Series A', color: 1, value: row => row.a },
  { key: 'b', label: 'Series B', color: 2, value: row => row.b },
  { key: 'c', label: 'Series C', color: 3, value: row => row.c },
];

const index = (row: Row) => row.period;

type Rgba = readonly [number, number, number, number];

const SLOT_1: Rgba = [13, 13, 13, 255];
const SLOT_2: Rgba = [56, 56, 56, 255];
const SLOT_3: Rgba = [99, 99, 99, 255];
const SLOT_1_DIMMED: Rgba = [147, 147, 147, 255];
const SLOT_1_DARK: Rgba = [213, 213, 213, 255];

beforeAll(async () => {
  await page.viewport(1280, 900);
});

afterEach(async () => {
  cleanup();
  await cdp().send('Emulation.setEmulatedMedia', { features: [] });
});

function GrowthChart({
  series: growthSeries = series,
  highlight,
  onRenderError,
}: Readonly<{
  series?: ChartSeries<Row>[];
  highlight?: BarChartHighlight;
  onRenderError?: (error: Error) => void;
}>) {
  return (
    <div style={{ width: 640, colorScheme: 'light dark' }}>
      <BarChart.Root
        aria-label='Growth'
        data={rows}
        index={index}
        series={growthSeries}
        highlight={highlight}
        onRenderError={onRenderError}
      />
    </div>
  );
}

async function renderChart(element: React.ReactElement) {
  const view = render(element);
  await expect.poll(() => screen.queryByRole('img', { name: 'Growth' })).toBeTruthy();
  return view;
}

function canvas() {
  const element = screen.getByRole('img', { name: 'Growth' });
  if (!(element instanceof HTMLCanvasElement)) {
    throw new Error('The chart image is not a canvas');
  }
  return element;
}

function surface() {
  return screen.queryByRole('button', { name: 'Growth' }) ?? screen.getByRole('group', { name: 'Growth' });
}

function plot() {
  return surface().getBoundingClientRect();
}

function segmentCenter(category: number, position: number) {
  const box = plot();
  const step = box.width / rows.length;
  return { x: box.left + step * (category + 0.5), y: box.bottom - (box.height * (position + 0.5)) / 3 };
}

function canvasPixel({ x, y }: { x: number; y: number }): Rgba {
  const element = canvas();
  const box = element.getBoundingClientRect();
  const ratio = element.width / box.width;
  const data = element
    .getContext('2d')
    ?.getImageData(Math.round((x - box.left) * ratio), Math.round((y - box.top) * ratio), 1, 1).data;
  return [data?.[0] ?? -1, data?.[1] ?? -1, data?.[2] ?? -1, data?.[3] ?? -1];
}

async function screenPixel({ x, y }: { x: number; y: number }): Promise<Rgba> {
  const target = document.body;
  const base64 = await page.screenshot({ element: target, save: false });
  const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
  const ratio = bitmap.width / target.getBoundingClientRect().width;
  const scratch = new OffscreenCanvas(1, 1);
  const context = scratch.getContext('2d');
  context?.drawImage(bitmap, Math.round(x * ratio), Math.round(y * ratio), 1, 1, 0, 0, 1, 1);
  const data = context?.getImageData(0, 0, 1, 1).data;
  return [data?.[0] ?? -1, data?.[1] ?? -1, data?.[2] ?? -1, data?.[3] ?? -1];
}

function near(actual: Rgba, expected: Rgba) {
  return actual.every((channel, i) => Math.abs(channel - (expected[i] ?? 0)) <= 1);
}

function paintedBar(category: number) {
  const element = canvas();
  const box = element.getBoundingClientRect();
  const ratio = element.width / box.width;
  const step = plot().width / rows.length;
  const row = Math.round((segmentCenter(category, 0).y - box.top) * ratio);
  const data = element.getContext('2d')?.getImageData(0, row, element.width, 1).data ?? [];
  const columns = [...Array(element.width).keys()].filter(column => {
    const x = box.left + column / ratio;
    return (
      (data[column * 4 + 3] ?? 0) > 0 && x >= plot().left + step * category && x < plot().left + step * (category + 1)
    );
  });
  return { left: box.left + (columns[0] ?? NaN) / ratio, right: box.left + ((columns.at(-1) ?? NaN) + 1) / ratio };
}

function hover({ x, y }: { x: number; y: number }) {
  surface().dispatchEvent(
    new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse' }),
  );
}

describe('BarChart.Legend', () => {
  it('grows a described item to a fingertip-sized target under a coarse pointer', async () => {
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    try {
      render(
        <div style={{ padding: 40 }}>
          <BarChart.Legend items={[{ key: 'a', label: 'Series A', color: 1, description: 'About A' }]} />
        </div>,
      );
      const trigger = screen.getByRole('button', { name: 'Series A' });
      const box = trigger.getBoundingClientRect();
      const reach = (44 - box.height) / 2 - 1;

      expect(reach).toBeGreaterThan(0);
      expect(document.elementFromPoint(box.left + box.width / 2, box.top - reach)).toBe(trigger);
      expect(document.elementFromPoint(box.left + box.width / 2, box.bottom + reach)).toBe(trigger);
    } finally {
      await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });
});

describe('Chart parts', () => {
  it('paints each series in its palette slot', async () => {
    await renderChart(<GrowthChart />);
    expect(document.querySelector('.cl-chart')).toHaveAttribute('data-state', 'ready');

    for (const [position, color] of [SLOT_1, SLOT_2, SLOT_3].entries()) {
      await expect.poll(() => near(canvasPixel(segmentCenter(1, position)), color)).toBe(true);
    }
  });

  it('dims the bars outside the highlight with an opaque mix that hides the grid line', async () => {
    await renderChart(<GrowthChart highlight={{ category: 'B' }} />);
    const gridLine = [...document.querySelectorAll('.cl-chart-grid-line')].find(line => {
      const y = line.getBoundingClientRect().top;
      const bottom = plot().bottom;
      return y < bottom - 10 && y > bottom - plot().height / 3 + 10;
    });
    if (!gridLine) {
      throw new Error('No grid line crosses the first segment');
    }
    const onLine = { x: segmentCenter(0, 0).x, y: gridLine.getBoundingClientRect().top + 0.5 };

    await expect.poll(() => near(canvasPixel(onLine), SLOT_1_DIMMED)).toBe(true);
    expect(near(await screenPixel(onLine), SLOT_1_DIMMED)).toBe(true);
    expect(near(canvasPixel(segmentCenter(1, 0)), SLOT_1)).toBe(true);
  });

  it('keeps the highlighted series at full strength and dims the others', async () => {
    await renderChart(<GrowthChart highlight={{ series: 'b' }} />);

    await expect.poll(() => near(canvasPixel(segmentCenter(1, 1)), SLOT_2)).toBe(true);
    expect(near(canvasPixel(segmentCenter(1, 0)), SLOT_1_DIMMED)).toBe(true);
  });

  it('colors the grid, labels and tooltip from the border, secondary text and surface tokens', async () => {
    const root = document.documentElement.style;
    const tokens = {
      '--cl-color-border': 'rgb(255, 0, 0)',
      '--cl-color-foreground-secondary': 'rgb(0, 128, 0)',
      '--cl-color-surface': 'rgb(0, 0, 255)',
    };
    for (const [name, value] of Object.entries(tokens)) {
      root.setProperty(name, value);
    }
    try {
      await renderChart(<GrowthChart />);

      expect(document.querySelector('.cl-chart-grid-line')).toHaveStyle({ stroke: 'rgb(255, 0, 0)' });
      expect(document.querySelector('.cl-chart-y-tick')).toHaveStyle({ fill: 'rgb(0, 128, 0)' });

      hover(segmentCenter(1, 1));
      await expect.poll(() => document.querySelector('.cl-chart-tooltip')).toBeTruthy();
      expect(document.querySelector('.cl-chart-tooltip')).toHaveStyle({ backgroundColor: 'rgb(0, 0, 255)' });
    } finally {
      for (const name of Object.keys(tokens)) {
        root.removeProperty(name);
      }
    }
  });

  it('does not dim on hover without a highlight, and draws the hover band behind the bars', async () => {
    await renderChart(<GrowthChart />);
    const bar = segmentCenter(1, 0);
    await expect.poll(() => near(canvasPixel(bar), SLOT_1)).toBe(true);
    const besideBar = { x: bar.x + 40, y: bar.y };
    const bandBefore = await screenPixel(besideBar);

    hover(bar);

    await expect.poll(() => document.querySelector('.cl-chart-cursor')).toBeTruthy();
    await expect.poll(async () => near(await screenPixel(besideBar), bandBefore)).toBe(false);
    expect(near(await screenPixel(bar), SLOT_1)).toBe(true);
    expect(near(canvasPixel(segmentCenter(0, 0)), SLOT_1)).toBe(true);
    expect(document.elementFromPoint(bar.x, bar.y)).toBe(surface());
  });

  it('opens a tooltip with the period and one row per series, top of the stack first', async () => {
    await renderChart(<GrowthChart />);

    hover(segmentCenter(1, 1));

    await expect.poll(() => document.querySelector('.cl-chart-tooltip-content')).toBeTruthy();
    const content = document.querySelector('.cl-chart-tooltip-content');
    expect(content?.querySelector('.cl-chart-tooltip-heading')?.textContent).toBe('B');
    expect([...(content?.querySelectorAll('.cl-chart-tooltip-row') ?? [])].map(row => row.textContent)).toEqual([
      'Series C10',
      'Series B10',
      'Series A10',
    ]);
  });

  it('repaints when the preferred color scheme flips to dark', async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await renderChart(<GrowthChart />);
    const bar = segmentCenter(1, 0);
    await expect.poll(() => near(canvasPixel(bar), SLOT_1)).toBe(true);

    await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });

    await expect.poll(() => near(canvasPixel(bar), SLOT_1_DARK)).toBe(true);
  });

  it('offers a retry when the Canvas cannot paint, and paints again after it', async () => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    const errors: Error[] = [];
    HTMLCanvasElement.prototype.getContext = () => null;
    try {
      render(<GrowthChart onRenderError={error => errors.push(error)} />);
      expect(within(await screen.findByRole('alert')).getByText('The chart could not be displayed.')).toBeVisible();
      expect(document.querySelector('.cl-chart')).toHaveAttribute('data-state', 'error');
      expect(errors.map(error => error.name)).toEqual(['CanvasRenderError']);
    } finally {
      HTMLCanvasElement.prototype.getContext = getContext;
    }

    screen.getByRole('button', { name: 'Try again' }).click();

    await expect.poll(() => screen.queryByRole('img', { name: 'Growth' })).toBeTruthy();
    await expect.poll(() => near(canvasPixel(segmentCenter(1, 0)), SLOT_1)).toBe(true);
    expect(document.querySelector('.cl-chart')).toHaveAttribute('data-state', 'ready');
  });

  it('repaints when a series changes color', async () => {
    const { rerender } = await renderChart(<GrowthChart />);
    const bar = segmentCenter(1, 0);
    await expect.poll(() => near(canvasPixel(bar), SLOT_1)).toBe(true);

    rerender(<GrowthChart series={series.map(entry => (entry.key === 'a' ? { ...entry, color: 3 } : entry))} />);

    await expect.poll(() => near(canvasPixel(bar), SLOT_3)).toBe(true);
  });
});

type Week = { week: string; signups: number; returning: number };

const weeks: Week[] = [{ week: '2026-01-05', signups: 40, returning: 22 }];

const weekSeries: ChartSeries<Week>[] = [
  { key: 'signups', label: 'Sign-ups', color: 1, value: row => row.signups },
  { key: 'returning', label: 'Returning', color: 2, value: row => row.returning },
];

const getWeek = (row: Week) => row.week;

function WeekChart({
  data = weeks,
  projection,
  renderEmptyState,
  children,
}: Readonly<{
  data?: Week[];
  projection?: BarChartProjection;
  renderEmptyState?: () => React.ReactNode;
  children?: React.ReactNode;
}>) {
  return (
    <BarChart.Root
      aria-label='Growth'
      data={data}
      index={getWeek}
      series={weekSeries}
      projection={projection}
      renderEmptyState={renderEmptyState}
    >
      {children}
    </BarChart.Root>
  );
}

type Flow = { week: string; retained: number; added: number; lost: number; returned: number };

const flows: Flow[] = [{ week: '2026-01-05', retained: 30, added: 12, lost: -9, returned: -4 }];

const flowSeries: ChartSeries<Flow>[] = [
  { key: 'lost', label: 'Lost', color: 4, value: row => row.lost },
  { key: 'retained', label: 'Retained', color: 1, value: row => row.retained },
  { key: 'returned', label: 'Returned', color: 5, value: row => row.returned },
  { key: 'added', label: 'Added', color: 2, value: row => row.added },
];

const getFlowWeek = (row: Flow) => row.week;

function FlowChart({
  data = flows,
  series: seriesProp = flowSeries,
  selection,
  children,
}: Readonly<{
  data?: Flow[];
  series?: ChartSeries<Flow>[];
  selection?: BarSelection;
  children?: React.ReactNode;
}>) {
  return (
    <BarChart.Root
      aria-label='Flows'
      data={data}
      index={getFlowWeek}
      series={seriesProp}
      projection={{ category: '2026-01-05', value: 50, label: 'Projected' }}
      selection={selection}
    >
      {children}
    </BarChart.Root>
  );
}

const legendLabels = () => screen.getAllByRole('listitem').map(item => item.textContent);

describe('BarChart.Legend in a chart', () => {
  it('lists the series top to bottom as the bars draw, above the plot', () => {
    render(<WeekChart />);

    expect(legendLabels()).toEqual(['Returning', 'Sign-ups']);
    const legend = document.querySelector('.cl-chart-legend');
    const plot = document.querySelector('.cl-chart-plot');
    expect(legend?.closest('.cl-chart-plot')).toBeNull();
    expect(legend && plot && legend.compareDocumentPosition(plot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('adds a labelled projection as a dashed entry', () => {
    render(<WeekChart projection={{ category: '2026-01-05', value: 80, label: 'Projected' }} />);

    expect(legendLabels()).toEqual(['Returning', 'Sign-ups', 'Projected']);
    expect(screen.getByText('Projected').querySelector('.cl-chart-swatch')).toHaveAttribute('data-swatch', 'dashed');
  });

  it('renders each label through its children and keeps the swatch', () => {
    render(<WeekChart>{<BarChart.Legend>{item => `${item.label} (weekly)`}</BarChart.Legend>}</WeekChart>);

    const items = screen.getAllByRole('listitem');
    expect(items.map(item => item.textContent)).toEqual(['Returning (weekly)', 'Sign-ups (weekly)']);
    expect(items[0]?.querySelector('.cl-chart-swatch')).toHaveAttribute('data-swatch', 'square');
  });

  it('lists the series with no positive value after the stack above zero, from the zero line down', () => {
    render(<FlowChart />);

    expect(legendLabels()).toEqual(['Added', 'Retained', 'Lost', 'Returned', 'Projected']);
  });

  it('lists a series whose values are all zero with the series below zero, in declared order', () => {
    const paused: ChartSeries<Flow> = { key: 'paused', label: 'Paused', color: 6, value: () => 0 };
    render(<FlowChart series={[...flowSeries.slice(0, 1), paused, ...flowSeries.slice(1)]} />);

    expect(legendLabels()).toEqual(['Added', 'Retained', 'Lost', 'Paused', 'Returned', 'Projected']);
  });

  it('goes wherever the layout places it, such as in a row beside an action', () => {
    render(
      <FlowChart>
        <header className='chart-header'>
          <BarChart.Legend />
          <button type='button'>Export</button>
        </header>
        <BarChart.Plot />
      </FlowChart>,
    );

    expect(document.querySelector('.cl-chart-legend')?.parentElement).toHaveClass('chart-header');
    expect(legendLabels()).toEqual(['Added', 'Retained', 'Lost', 'Returned', 'Projected']);
  });

  it('leaves out a projection whose category is not in the data', () => {
    render(<WeekChart projection={{ category: '2026-02-02', value: 80, label: 'Projected' }} />);

    expect(legendLabels()).toEqual(['Returning', 'Sign-ups']);
  });
});

describe('BarChart.Root states', () => {
  it('is ready with rows', () => {
    render(<WeekChart />);

    expect(document.querySelector('.cl-chart')).toHaveAttribute('data-state', 'ready');
    expect(document.querySelector('.cl-chart')).toHaveAttribute('data-chart', 'bar');
    expect(screen.queryByText('No data to show')).toBeNull();
  });

  it('shows the default empty state without rows', () => {
    render(<WeekChart data={[]} />);

    expect(screen.getByText('No data to show')).toBeInTheDocument();
    expect(document.querySelector('.cl-chart')).toHaveAttribute('data-state', 'empty');
  });

  it('renders the caller empty state instead', () => {
    render(
      <WeekChart
        data={[]}
        renderEmptyState={() => <p>Connect a data source</p>}
      />,
    );

    expect(screen.getByText('Connect a data source')).toBeInTheDocument();
    expect(screen.queryByText('No data to show')).toBeNull();
  });
});

function renderCustomTooltip({ heading, active }: ChartTooltipData<ActiveBar<Row>>) {
  return <p className='custom-tooltip'>{`${heading}: ${active.datum.a + active.datum.b}`}</p>;
}

function CustomTooltipChart() {
  return (
    <div style={{ width: 640 }}>
      <BarChart.Root
        aria-label='Growth'
        data={rows}
        index={index}
        series={series}
        tooltip={renderCustomTooltip}
      >
        <BarChart.Plot>
          <BarChart.Bars />
          <BarChart.Tooltip />
        </BarChart.Plot>
      </BarChart.Root>
    </div>
  );
}

function LayeredChart({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div style={{ width: 640 }}>
      <BarChart.Root
        aria-label='Growth'
        data={rows}
        index={index}
        series={series}
      >
        <BarChart.Plot>{children}</BarChart.Plot>
      </BarChart.Root>
    </div>
  );
}

function plotInset() {
  const root = document.querySelector('.cl-chart-plot')?.getBoundingClientRect();
  const box = plot();
  if (!root) {
    throw new Error('No plot');
  }
  return { left: Math.round(box.left - root.left), bottom: Math.round(root.bottom - box.bottom) };
}

describe('BarChart.Plot', () => {
  it('leaves room beside the plot only for the axes it draws', async () => {
    const { rerender } = await renderChart(
      <LayeredChart>
        <BarChart.Bars />
        <BarChart.YAxis />
        <BarChart.XAxis />
        <BarChart.Tooltip />
      </LayeredChart>,
    );
    expect(plotInset()).toEqual({ left: 44, bottom: 32 });

    rerender(
      <LayeredChart>
        <BarChart.Bars />
        <BarChart.XAxis />
        <BarChart.Tooltip />
      </LayeredChart>,
    );
    await expect.poll(plotInset).toEqual({ left: 0, bottom: 32 });

    rerender(
      <LayeredChart>
        <BarChart.Bars />
        <BarChart.Tooltip />
      </LayeredChart>,
    );
    await expect.poll(plotInset).toEqual({ left: 0, bottom: 0 });
  });

  it('takes no focus without BarChart.Tooltip', async () => {
    await renderChart(
      <LayeredChart>
        <BarChart.Bars />
      </LayeredChart>,
    );

    expect(screen.queryByRole('group', { name: 'Growth' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Growth' })).toBeNull();
    expect(document.querySelector('.cl-chart-selection')).toBeNull();
  });
});

describe('BarChart.Tooltip position', () => {
  async function openTooltip(category: number) {
    hover(segmentCenter(category, 1));
    await expect.poll(() => document.querySelector<HTMLElement>('.cl-chart-tooltip')?.style.visibility).toBe('');
    const tooltip = document.querySelector('.cl-chart-tooltip');
    if (!tooltip) {
      throw new Error('The tooltip did not open');
    }
    return tooltip;
  }

  async function expectGapBesideBar(category: number, side: 'left' | 'right') {
    const tooltip = await openTooltip(category);
    await expect.poll(() => tooltip.getAttribute('data-side')).toBe(side);
    const bar = paintedBar(category);
    const gap = () => {
      const box = tooltip.getBoundingClientRect();
      return side === 'left' ? bar.left - box.right : box.left - bar.right;
    };
    await expect.poll(gap).toBeCloseTo(4, 0);
  }

  it('sits 4px beside the painted bar on either side', async () => {
    await renderChart(<GrowthChart />);

    expect(paintedBar(0).right - paintedBar(0).left).toBe(32);
    await expectGapBesideBar(0, 'right');
    await expectGapBesideBar(2, 'left');
  });

  it('sits 4px beside a bar wider than the default cap', async () => {
    const style = document.createElement('style');
    style.textContent = '.uncapped .cl-chart-bar { max-width: none !important; }';
    document.head.append(style);
    try {
      await renderChart(
        <div className='uncapped'>
          <GrowthChart />
        </div>,
      );

      expect(paintedBar(0).right - paintedBar(0).left).toBeGreaterThan(100);
      await expectGapBesideBar(0, 'right');
      await expectGapBesideBar(2, 'left');
    } finally {
      style.remove();
    }
  });
});

describe('BarChart.Tooltip keyboard', () => {
  it('describes the keys in the language of the localization', async () => {
    await renderChart(
      <MosaicLocalizationContext.Provider
        value={resolveLocalization({
          overrides: {
            chart: {
              keyboardNavigate: 'Gauche et Droite choisissent une période.',
              keyboardSections: 'Haut et Bas choisissent une section.',
              keyboardDismiss: 'Échap ferme.',
            },
          },
        })}
      >
        <GrowthChart />
      </MosaicLocalizationContext.Provider>,
    );
    expect(surface()).toHaveAccessibleDescription('Gauche et Droite choisissent une période. Échap ferme.');
  });

  it('announces the focused period with each series label and value', async () => {
    await renderChart(<GrowthChart />);
    surface().focus();
    await expect.poll(() => screen.getByRole('status').textContent).toBe('A, Series A 10, Series B 10, Series C 10');
  });
});

describe('BarChart.TooltipContent', () => {
  const Floating = ({ footer }: Readonly<{ footer?: React.ReactNode }>) => (
    <div style={{ position: 'absolute', top: 0, left: 0 }}>
      <BarChart.TooltipContent
        heading='Jan 5, 2026'
        rows={[{ key: 'signups', label: 'Sign-ups', color: 1, value: '40' }]}
        footer={footer}
      />
    </div>
  );
  const contentWidth = () => document.querySelector('.cl-chart-tooltip-content')?.getBoundingClientRect().width;

  it('wraps a long footer to the width of the rows', () => {
    const { rerender } = render(<Floating />);
    const width = contentWidth();

    rerender(<Floating footer={<p>Churned users were active last period but did not return this period</p>} />);

    expect(contentWidth()).toBe(width);
    expect(screen.getByText(/Churned users/).getBoundingClientRect().height).toBeGreaterThan(30);
  });
});

describe('BarChart.Root tooltip', () => {
  const quietWeek: Flow = { week: '2026-01-12', retained: 30, added: 0, lost: 0, returned: -4 };
  const tooltipRows = () => [...document.querySelectorAll('.cl-chart-tooltip-row')].map(row => row.textContent);

  it('lists a zero value in the section of its series, from the data', async () => {
    const { rerender } = render(
      <FlowChart
        data={[...flows, quietWeek]}
        selection={{ category: '2026-01-12', section: 'negative' }}
      />,
    );

    await expect.poll(tooltipRows).toEqual(['Lost0', 'Returned-4']);

    rerender(
      <FlowChart
        data={[...flows, quietWeek]}
        selection={{ category: '2026-01-12', section: 'positive' }}
      />,
    );

    await expect.poll(tooltipRows).toEqual(['Added0', 'Retained30']);
  });

  it('renders the tooltip prop with the selected period instead of the default rows', async () => {
    await renderChart(<CustomTooltipChart />);

    hover(segmentCenter(1, 1));

    await expect.poll(() => document.querySelector('.custom-tooltip')?.textContent).toBe('B: 20');
    expect(document.querySelector('.cl-chart-tooltip-content')).toBeNull();
  });
});
