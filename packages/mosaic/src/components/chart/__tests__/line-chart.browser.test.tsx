import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { LineChart, type LineChartRootProps, type LineChartSeries } from '..';

type Row = { week: string; recent: number | null; older: number; goal: number };

const rows: Row[] = [
  { week: 'W1', recent: 100, older: 100, goal: 50 },
  { week: 'W2', recent: 80, older: 70, goal: 50 },
  { week: 'W3', recent: null, older: 0, goal: 50 },
];

const series: LineChartSeries<Row>[] = [
  { key: 'recent', label: 'Recent', color: 1, value: row => row.recent },
  { key: 'older', label: 'Older', color: 3, value: row => row.older },
  { key: 'goal', label: 'Goal', color: 'rgb(255, 0, 0)', dashed: true, value: row => row.goal },
];

beforeAll(async () => {
  await page.viewport(1280, 900);
});

afterEach(cleanup);

async function renderChart(props: Partial<LineChartRootProps<Row>> = {}) {
  render(
    <div style={{ width: 640 }}>
      <LineChart.Root
        aria-label='Retention'
        data={rows}
        index={row => row.week}
        series={series}
        {...props}
      />
    </div>,
  );
  return screen.findByRole('img', { name: 'Retention' });
}

const surface = () => screen.getByRole('group', { name: 'Retention' });

function line(key: string) {
  const element = document.querySelector(`.cl-chart-line[data-series='${key}']`);
  if (!element) {
    throw new Error(`No line for ${key}`);
  }
  return element;
}

/** Sides on which the painted marks pass the drawing, which clips them. */
function clippedSides(drawing: HTMLElement) {
  const frame = drawing.getBoundingClientRect();
  return Array.from(drawing.querySelectorAll('.cl-chart-dot, .cl-chart-line path')).flatMap(mark => {
    const box = mark.getBoundingClientRect();
    return [
      ...(box.left < frame.left ? ['left'] : []),
      ...(box.right > frame.right ? ['right'] : []),
      ...(box.top < frame.top ? ['top'] : []),
      ...(box.bottom > frame.bottom ? ['bottom'] : []),
    ];
  });
}

describe('LineChart', () => {
  it('paints the first series on top', async () => {
    await renderChart();
    expect(line('goal').compareDocumentPosition(line('older'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(line('older').compareDocumentPosition(line('recent'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('draws each series in its color, dashed where asked', async () => {
    await renderChart();
    const goal = getComputedStyle(line('goal').querySelector('path') ?? line('goal'));
    const older = getComputedStyle(line('older').querySelector('path') ?? line('older'));
    expect(goal.stroke).toBe('rgb(255, 0, 0)');
    expect(goal.strokeDasharray).not.toBe('none');
    expect(older.strokeDasharray).toBe('none');
  });

  it('gives a dashed series a dashed swatch in the legend', async () => {
    await renderChart();
    const swatches = screen
      .getAllByRole('listitem')
      .map(item => item.querySelector('.cl-chart-swatch')?.getAttribute('data-swatch'));
    expect(swatches).toEqual(['line', 'line', 'dashed']);
  });

  it('lists the series with a value in series order, and leaves out a missing one', async () => {
    await renderChart();
    const tooltipRows = () =>
      within(screen.getByText(/^W\d$/, { selector: '.cl-chart-tooltip *' }).closest('.cl-chart-tooltip') as HTMLElement)
        .getAllByRole('listitem')
        .map(row => row.textContent);

    surface().focus();
    await expect.poll(tooltipRows).toEqual(['Recent100', 'Older100', 'Goal50']);
    await userEvent.keyboard('{End}');
    await expect.poll(tooltipRows).toEqual(['Older0', 'Goal50']);
  });

  it('keeps dots at the edges whole without axes', async () => {
    const drawing = await renderChart({
      children: (
        <LineChart.Plot>
          <LineChart.Lines />
          <LineChart.Tooltip />
        </LineChart.Plot>
      ),
    });
    surface().focus();
    await expect.poll(() => drawing.querySelectorAll('.cl-chart-dot[data-active]').length).toBe(3);
    expect(clippedSides(drawing)).toEqual([]);

    await userEvent.keyboard('{End}');
    await expect.poll(() => drawing.querySelectorAll('.cl-chart-dot[data-active]').length).toBe(2);
    expect(clippedSides(drawing)).toEqual([]);
  });

  it('draws the same zero line when children replace the default lines', async () => {
    const zeroLine = () => {
      const { stroke, strokeWidth } = getComputedStyle(document.querySelector('.cl-chart-y-line') as Element);
      return { stroke, strokeWidth };
    };
    await renderChart();
    const byDefault = zeroLine();
    cleanup();

    await renderChart({
      children: (
        <LineChart.Plot>
          <LineChart.Lines>{() => <LineChart.YLine value={0} />}</LineChart.Lines>
        </LineChart.Plot>
      ),
    });
    expect(zeroLine()).toEqual(byDefault);
  });

  it('keeps a tooltip with only a heading beside the point on a narrow card', async () => {
    render(
      <div style={{ width: 300, marginTop: 200 }}>
        <LineChart.Root
          aria-label='Retention'
          data={rows}
          index={row => row.week}
          series={series}
          tooltip={() => <LineChart.TooltipContent heading='Dec 14, 2026' />}
        >
          <LineChart.Plot>
            <LineChart.Lines />
            <LineChart.Tooltip />
          </LineChart.Plot>
        </LineChart.Root>
      </div>,
    );
    await screen.findByRole('img', { name: 'Retention' });
    const box = surface().getBoundingClientRect();
    await userEvent.hover(surface(), { position: { x: box.width / 2, y: box.height / 2 } });

    const heading = await screen.findByText('Dec 14, 2026', { selector: '.cl-chart-tooltip *' });
    await expect.poll(() => heading.closest('.cl-chart-tooltip')?.getAttribute('data-side')).toBe('right');
  });

  it('draws a sparkline 24px tall, with nothing to focus', async () => {
    const drawing = await renderChart({
      height: 24,
      children: (
        <LineChart.Plot>
          <LineChart.Lines />
        </LineChart.Plot>
      ),
    });
    expect(drawing.getBoundingClientRect().height).toBe(24);
    expect(line('older').getBoundingClientRect().height).toBeGreaterThan(10);
    expect(clippedSides(drawing)).toEqual([]);
    expect(screen.queryByRole('group', { name: 'Retention' })).toBeNull();
  });
});
