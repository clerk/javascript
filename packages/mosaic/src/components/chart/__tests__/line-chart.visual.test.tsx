import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { LineChart, type LineChartSeries } from '..';

const weeks = [
  { week: '2026-01-05', september: 100, november: 100, goal: 100 },
  { week: '2026-01-12', september: 70, november: 78, goal: 66 },
  { week: '2026-01-19', september: 58, november: 69, goal: 57 },
  { week: '2026-01-26', september: null, november: 63, goal: 51 },
  { week: '2026-02-02', september: 47, november: null, goal: 47 },
  { week: '2026-02-09', september: 44, november: null, goal: 44 },
];

type Week = (typeof weeks)[number];

const series: LineChartSeries<Week>[] = [
  { key: 'november', label: 'November', color: 1, value: week => week.november },
  { key: 'september', label: 'September', color: 4, value: week => week.september },
  { key: 'goal', label: 'Goal', color: 'var(--cl-color-foreground-secondary)', dashed: true, value: week => week.goal },
];

const getWeek = (week: Week) => week.week;
const formatPercent = (value: number) => `${value}%`;

afterEach(() => {
  document.documentElement.style.colorScheme = '';
});

async function renderChart() {
  render(
    <div
      data-testid='frame'
      style={{ width: 640, padding: 16, background: 'var(--cl-color-surface)' }}
    >
      <LineChart.Root
        aria-label='Retention'
        data={weeks}
        index={getWeek}
        series={series}
        formatValue={formatPercent}
      />
    </div>,
  );
  await screen.findByRole('img', { name: 'Retention' });
  await userEvent.hover(screen.getByRole('group', { name: 'Retention' }), { position: { x: 130, y: 100 } });
  await screen.findByText('Jan 12, 2026', { selector: '.cl-chart-tooltip *' });
  return screen.getByTestId('frame');
}

describe('LineChart visual states', () => {
  it('draws the lines, a gap, the dots, a dashed goal and the selected week in light mode', async () => {
    const chart = await renderChart();

    await expect(page.elementLocator(chart)).toMatchScreenshot('line-chart-light');
  });

  it('draws the lines, a gap, the dots, a dashed goal and the selected week in dark mode', async () => {
    document.documentElement.style.colorScheme = 'dark';
    const chart = await renderChart();

    await expect(page.elementLocator(chart)).toMatchScreenshot('line-chart-dark');
  });
});
