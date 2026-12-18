import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dispatch, query } from '../../../__tests__/testing';
import { axe } from '../../test-utils/axe';
import { Chart, type UseLineChartOptions } from '..';
import { render, setupChart } from './fixtures';

beforeEach(setupChart);
afterEach(cleanup);

type Row = { period: string; users: number | null | undefined; goal?: number | null };

const series = [
  { key: 'users', label: 'Users', value: (row: Row) => row.users },
  { key: 'goal', label: 'Goal', value: (row: Row) => row.goal },
];
const index = (row: Row) => row.period;
const periods = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
const months = (...values: Row['users'][]): Row[] => values.map((users, i) => ({ period: periods[i] ?? '', users }));

const margin = { top: 0, right: 0, bottom: 0, left: 0 };

function TestLineChart(props: Omit<UseLineChartOptions<Row>, 'series' | 'index'>) {
  const chart = Chart.useLineChart({ margin, ...props, series, index });
  return (
    <Chart.Root
      chart={chart}
      aria-label='Growth'
    >
      <Chart.Lines>
        {lines =>
          lines.map(line => (
            <g key={line.key}>
              <Chart.Line line={line} />
              {line.dots.map(dot => (
                <Chart.Dot
                  key={dot.key}
                  dot={dot}
                  data-testid={`${line.key} ${dot.key}`}
                />
              ))}
            </g>
          ))
        }
      </Chart.Lines>
      <Chart.XAxis>
        {ticks =>
          ticks.map(tick => (
            <Chart.XTick
              key={tick.key}
              tick={tick}
            />
          ))
        }
      </Chart.XAxis>
      <Chart.Selection>
        <Chart.Cursor data-testid='cursor' />
        <Chart.Tooltip>{() => null}</Chart.Tooltip>
      </Chart.Selection>
    </Chart.Root>
  );
}

const userPath = () => document.querySelector("path[data-series='users']")?.getAttribute('d') ?? '';
const dots = () => screen.queryAllByTestId(/^users /).map(dot => dot.getAttribute('data-testid')?.slice(6));
const surface = () => query.group('Growth');

async function focusAndPress(...keys: string[]) {
  await dispatch.focusIn(surface());
  await dispatch.focus(surface());
  for (const key of keys) {
    await dispatch.keyDown(surface(), { key });
  }
}

describe('drawing a line', () => {
  it.each([null, undefined, NaN, Infinity])('breaks the line at %s', missing => {
    render(<TestLineChart data={months(10, 20, missing, 30, 40)} />);
    expect(userPath().match(/M/g)).toHaveLength(2);
  });

  it('draws through a real zero', () => {
    render(<TestLineChart data={months(10, 20, 0, 30, 40)} />);
    expect(userPath().match(/M/g)).toHaveLength(1);
  });

  it('spans the plot from edge to edge', () => {
    render(<TestLineChart data={months(10, 20, 30)} />);
    expect(userPath()).toMatch(/^M0,/);
    expect(userPath()).toMatch(/,600,0$/);
  });

  it('marks the values no line reaches and the end of a line that stops early', () => {
    render(<TestLineChart data={months(10, null, 20, 30, null)} />);
    expect(dots()).toEqual(['Jan', 'Apr']);
  });

  it('marks nothing on a line that reaches the final category', () => {
    render(<TestLineChart data={months(null, 10, 20, 30, 40)} />);
    expect(dots()).toEqual([]);
  });

  it('centers a single value as a dot', () => {
    render(<TestLineChart data={months(10)} />);
    expect(userPath()).toBe('');
    expect(screen.getByTestId('users Jan')).toHaveAttribute('cx', '300');
  });
});

describe('selecting on a line chart', () => {
  it('marks the selected value on each line that has one', async () => {
    render(<TestLineChart data={months(10, 20, 30)} />);
    await focusAndPress('ArrowRight');
    expect(dots()).toEqual(['Feb']);
    expect(screen.getByTestId('users Feb')).toHaveAttribute('data-active');
  });

  it('marks a selected line end once', async () => {
    render(<TestLineChart data={months(10, 20, null)} />);
    await focusAndPress('ArrowRight');
    expect(dots()).toEqual(['Feb']);
  });

  it('announces each series with a value, and leaves out the rest', async () => {
    render(
      <TestLineChart
        data={[
          { period: 'Jan', users: 0, goal: 50 },
          { period: 'Feb', users: null, goal: 60 },
        ]}
      />,
    );
    await focusAndPress();
    expect(query.status()).toHaveTextContent('Jan, Users 0, Goal 50');
    await focusAndPress('ArrowRight');
    expect(query.status()).toHaveTextContent(/^Feb, Goal 60$/);
  });

  it('selects nothing where no series has a value', async () => {
    const onSelectionChange = vi.fn();
    render(
      <TestLineChart
        data={months(10, null, 30)}
        onSelectionChange={onSelectionChange}
      />,
    );
    await focusAndPress('ArrowRight');
    expect(query.status()).toHaveTextContent('No values for this period');
    expect(onSelectionChange).toHaveBeenLastCalledWith(null);
  });

  it('names each missing period and keeps the cursor on it', async () => {
    render(<TestLineChart data={months(10, null, null, 30)} />);
    await focusAndPress('ArrowRight');
    expect(query.status().textContent).toBe('Feb, No values for this period');
    expect(screen.getByTestId('cursor')).toHaveStyle({ left: '200px' });
    expect(query.text('Feb')).toHaveAttribute('data-active');

    await dispatch.keyDown(surface(), { key: 'ArrowRight' });
    expect(query.status().textContent).toBe('Mar, No values for this period');
    expect(screen.getByTestId('cursor')).toHaveStyle({ left: '400px' });
  });

  it.each(['Escape', 'blur'])('removes the cursor from a missing period on %s', async leave => {
    render(<TestLineChart data={months(10, null, 30)} />);
    await focusAndPress('ArrowRight');
    if (leave === 'blur') {
      await dispatch.focusOut(surface());
      await dispatch.blur(surface());
    } else {
      await dispatch.keyDown(surface(), { key: leave });
    }
    expect(screen.queryByTestId('cursor')).not.toBeInTheDocument();
    expect(query.status().textContent).toBe('');
  });
});

it('has no accessibility violations', async () => {
  const { container } = render(<TestLineChart data={months(10, 20, 30)} />);
  expect(await axe(container)).toHaveNoViolations();
});

it('throws when Chart.Lines gets a bar chart', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  function Mismatched() {
    const chart = Chart.useBarChart({ data: months(1), series, index });
    return (
      <Chart.Root
        chart={chart}
        aria-label='Growth'
      >
        <Chart.Lines />
      </Chart.Root>
    );
  }
  expect(() => render(<Mismatched />)).toThrow('<Chart.Lines> needs a chart from Chart.useLineChart');
});
