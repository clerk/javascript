import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import type {} from '@vitest/browser-playwright';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';

import { Dialog } from '../../dialog';
import { BarChart, Chart, type ChartRange, type ChartSeries, LineChart } from '..';

const data = [1000, 3, 5, 1, 6, 7, 2, 8, 9, 4, 2];
const series: ChartSeries<number>[] = [{ key: 'users', label: 'Users', color: 1, value: value => value }];
const index = (_: number, i: number) => 'Day ' + i;

beforeAll(async () => {
  await page.viewport(1280, 900);
});
afterEach(cleanup);

async function drag(surface: HTMLElement, start: number, end: number, beforeRelease?: () => Promise<void>) {
  const { left, top, width, height } = surface.getBoundingClientRect();
  const send = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', ratio: number) =>
    cdp().send('Input.dispatchMouseEvent', {
      type,
      x: left + width * ratio,
      y: top + height / 2,
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: 1,
    });
  await send('mousePressed', start);
  await send('mouseMoved', end);
  await beforeRelease?.();
  await send('mouseReleased', end);
}

function Dashboard({
  kind = LineChart,
  activate,
}: {
  kind?: typeof BarChart | typeof LineChart;
  activate?: () => void;
}) {
  const zoom = Chart.useZoom();
  const Root = kind.Root;
  return (
    <>
      <Root
        data={data}
        index={index}
        series={series}
        aria-label='Users'
        zoom={zoom}
        onActivate={activate}
      >
        <kind.Plot />
        <Chart.Overview />
      </Root>
      {zoom.canGoBack ? <button onClick={zoom.back}>Back</button> : null}
      {zoom.range ? <button onClick={zoom.reset}>Reset zoom</button> : null}
    </>
  );
}

describe('Horizontal zoom', () => {
  for (const kind of [LineChart, BarChart]) {
    it(
      'zooms in either direction, pans and returns to previous ranges on ' + (kind === LineChart ? 'lines' : 'bars'),
      async () => {
        const activate = vi.fn();
        render(
          <div style={{ width: 620 }}>
            <Dashboard
              kind={kind}
              activate={activate}
            />
          </div>,
        );
        const surface = await screen.findByRole('button', { name: 'Users' });
        const ticks = () => Array.from(document.querySelectorAll('.cl-chart-y-tick'), tick => tick.textContent);
        const height = surface.getBoundingClientRect().height;
        const original = ticks();
        expect(original.length).toBeGreaterThan(1);
        await drag(surface, 0.8, 0.2);
        const slider = await screen.findByRole('slider', { name: 'Move visible range' });
        expect(slider).toHaveAttribute('aria-valuetext', 'Day 2 – Day 8');
        expect(ticks()).toEqual(original);
        expect(surface.getBoundingClientRect().height).toBe(height);
        expect(activate).not.toHaveBeenCalled();
        slider.focus();
        await userEvent.keyboard('{ArrowRight}');
        await waitFor(() => expect(slider).toHaveAttribute('aria-valuetext', 'Day 3 – Day 9'));
        await drag(surface, 0.2, 0.8);
        expect(slider).toHaveAttribute('aria-valuetext', 'Day 4 – Day 8');
        await userEvent.click(screen.getByRole('button', { name: 'Back' }));
        expect(slider).toHaveAttribute('aria-valuetext', 'Day 3 – Day 9');
        surface.focus();
        await userEvent.keyboard('{Home}{ArrowRight}{Enter}');
        expect(activate.mock.calls[0]?.[0]).toMatchObject({ datumIndex: 4, datum: 6 });
        await userEvent.click(screen.getByRole('button', { name: 'Reset zoom' }));
        expect(screen.queryByRole('slider')).toBeNull();
      },
    );
  }

  it('shares a range across charts and external controls, with a brush independent of the tooltip', async () => {
    function SharedCharts() {
      const zoom = Chart.useZoom();
      return (
        <>
          <button onClick={() => zoom.setRange({ start: 'Day 2', end: 'Day 8' })}>Choose week</button>
          <output>{zoom.range ? [zoom.range.start, zoom.range.end].join(' to ') : 'All days'}</output>
          <LineChart.Root
            aria-label='Daily users'
            data={data}
            index={index}
            series={series}
            zoom={zoom}
          >
            <LineChart.Plot>
              <LineChart.Lines />
              <LineChart.XAxis />
              <Chart.Brush data-testid='drag' />
            </LineChart.Plot>
          </LineChart.Root>
          <BarChart.Root
            aria-label='Weekly users'
            data={data.slice(1)}
            index={(_, i) => 'Day ' + (i + 1)}
            series={series}
            zoom={zoom}
          >
            <BarChart.Plot />
            <Chart.Overview aria-label='Scroll days' />
          </BarChart.Root>
        </>
      );
    }
    render(<SharedCharts />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose week' }));
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByText('Day 2 to Day 8')).toBeVisible();
    const slider = await screen.findByRole('slider', { name: 'Scroll days' });
    expect(slider).toHaveAttribute('aria-valuetext', 'Day 2 – Day 8');
    expect(slider).toHaveValue('1');
    const surface = screen.getAllByRole('group')[0];
    if (!surface) {
      throw new Error('Missing interaction surface');
    }
    await drag(surface, 0.2, 0.8, async () => {
      expect(await screen.findByTestId('drag')).toBeVisible();
    });
    expect(slider).toHaveAttribute('aria-valuetext', 'Day 3 – Day 7');
    expect(screen.getByText('Day 3 to Day 7')).toBeVisible();
    expect(screen.getAllByText('Day 3')).toHaveLength(2);
  });

  it('cancels the brush before Escape can dismiss a dialog', async () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog.Root
        defaultOpen
        onOpenChange={onOpenChange}
      >
        <Dialog.Popup
          aria-label='Report'
          height={400}
        >
          <div style={{ width: 400 }}>
            <Dashboard />
          </div>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    const surface = await screen.findByRole('group', { name: 'Users' });
    await drag(surface, 0.2, 0.7, async () => {
      await waitFor(() => expect(document.querySelector('.cl-chart-brush')).toBeVisible());
      await userEvent.keyboard('{Escape}');
    });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('slider')).toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalled();
  });

  it('does not animate filtering, replacing or emptying the dataset as a zoom', async () => {
    function Filtered({ rows }: { rows: number[] }) {
      const zoom = Chart.useZoom();
      return (
        <LineChart.Root
          aria-label='Rows'
          data={rows}
          index={String}
          series={series}
          zoom={zoom}
        />
      );
    }
    const view = render(<Filtered rows={[1, 2, 3, 4, 5]} />);
    await screen.findByRole('group', { name: 'Rows' });
    const animate = vi.spyOn(HTMLElement.prototype, 'animate');
    try {
      view.rerender(<Filtered rows={[2, 3, 4]} />);
      view.rerender(<Filtered rows={[3]} />);
      view.rerender(<Filtered rows={[]} />);
      expect(animate).not.toHaveBeenCalled();
    } finally {
      animate.mockRestore();
    }
  });

  it('allows native touch gestures on disabled and two-category plots', async () => {
    function Limited({ disabled }: { disabled: boolean }) {
      const zoom = Chart.useZoom({ range: { start: 'Day 1', end: disabled ? 'Day 4' : 'Day 2' } });
      return (
        <LineChart.Root
          aria-label='Rows'
          disabled={disabled}
          data={data}
          index={index}
          series={series}
          zoom={zoom}
        >
          <LineChart.Plot />
          <Chart.Overview />
        </LineChart.Root>
      );
    }
    const view = render(<Limited disabled />);
    const surface = await screen.findByRole('group', { name: 'Rows' });
    expect(getComputedStyle(surface).cursor).not.toBe('crosshair');
    expect(getComputedStyle(screen.getByRole('slider')).cursor).toBe('not-allowed');
    view.rerender(<Limited disabled={false} />);
    expect(getComputedStyle(surface).touchAction).toBe('auto');
  });

  it('handles a synthetic pointer without native capture', async () => {
    render(<Dashboard />);
    const surface = await screen.findByRole('group', { name: 'Users' });
    const { left, top, width } = surface.getBoundingClientRect();
    const pointer = { bubbles: true, isPrimary: true, pointerId: 42, pointerType: 'mouse', clientY: top + 10 };
    surface.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, clientX: left + width * 0.2 }));
    surface.dispatchEvent(new PointerEvent('pointerup', { ...pointer, clientX: left + width * 0.8 }));
    expect(await screen.findByRole('slider')).toHaveAttribute('aria-valuetext', 'Day 2 – Day 8');
  });

  it('cancels a drag without activating, and keeps a click available', async () => {
    const activate = vi.fn();
    render(<Dashboard activate={activate} />);
    const surface = await screen.findByRole('button', { name: 'Users' });
    await drag(surface, 0.2, 0.7, async () => {
      await waitFor(() => expect(document.querySelector('.cl-chart-brush')).toBeVisible());
      await userEvent.keyboard('{Escape}');
    });
    expect(screen.queryByRole('button', { name: 'Reset zoom' })).toBeNull();
    expect(activate).not.toHaveBeenCalled();
    await drag(surface, 0.5, 0.501);
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it('keeps a drag through value updates and cancels it when the category order changes', async () => {
    const onRangeChange = vi.fn();
    const activate = vi.fn();
    function Live({ keys, values }: { keys: string[]; values: number[] }) {
      const zoom = Chart.useZoom({ onRangeChange });
      return (
        <LineChart.Root
          aria-label='Live'
          data={values}
          index={(_, i) => keys[i] ?? String(i)}
          series={series}
          zoom={zoom}
          onActivate={activate}
        />
      );
    }
    const keys = data.map(index);
    const view = render(
      <Live
        keys={keys}
        values={data}
      />,
    );
    const surface = await screen.findByRole('button', { name: 'Live' });
    await drag(surface, 0.2, 0.7, async () => {
      await waitFor(() => expect(document.querySelector('.cl-chart-brush')).toBeVisible());
      view.rerender(
        <Live
          keys={[...keys]}
          values={data.map(value => value + 1)}
        />,
      );
      expect(document.querySelector('.cl-chart-brush')).toBeVisible();
      view.rerender(
        <Live
          keys={[...keys].reverse()}
          values={data}
        />,
      );
    });
    expect(onRangeChange).not.toHaveBeenCalled();
    expect(activate).not.toHaveBeenCalled();
    expect(document.querySelector('.cl-chart-brush')).toBeNull();
    await drag(surface, 0.2, 0.7);
    expect(onRangeChange).toHaveBeenCalledWith({ start: 'Day 8', end: 'Day 3' });
  });

  it('aligns the brush with the selected periods in RTL and clamps a release outside the plot', async () => {
    render(
      <div
        dir='rtl'
        style={{ width: 620 }}
      >
        <Dashboard />
      </div>,
    );
    const surface = await screen.findByRole('group', { name: 'Users' });
    const bounds = surface.getBoundingClientRect();
    await drag(surface, 0.4, 1.2, async () => {
      await waitFor(() => expect(document.querySelector('.cl-chart-brush')).toBeVisible());
      const band = document.querySelector('.cl-chart-brush')?.getBoundingClientRect();
      expect(band?.left).toBeCloseTo(bounds.left + bounds.width * 0.4, 0);
      expect(band?.right).toBeCloseTo(bounds.right, 0);
    });
    expect(await screen.findByRole('button', { name: 'Reset zoom' })).toBeVisible();
  });

  it('zooms by touch without motion when reduced motion is requested', async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    try {
      render(
        <div style={{ width: 340 }}>
          <Dashboard kind={BarChart} />
        </div>,
      );
      const surface = await screen.findByRole('group', { name: 'Users' });
      const { left, width, top, height } = surface.getBoundingClientRect();
      const y = top + height / 2;
      await cdp().send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: left + width * 0.2, y }] });
      await cdp().send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: left + width * 0.8, y }] });
      await cdp().send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      expect(await screen.findByRole('slider')).toHaveAttribute('aria-valuetext', 'Day 2 – Day 8');
      expect(document.querySelector('.cl-chart-plot')?.getAnimations({ subtree: true })).toHaveLength(0);
    } finally {
      await cdp().send('Emulation.setEmulatedMedia', { features: [] });
    }
  });

  it('skips the current range when panning back onto a previous selection', async () => {
    function Panning() {
      const zoom = Chart.useZoom({ defaultRange: { start: 'Day 1', end: 'Day 8' } });
      return (
        <>
          <button onClick={() => zoom.setRange({ start: 'Day 2', end: 'Day 5' })}>First</button>
          <button onClick={() => zoom.setRange({ start: 'Day 3', end: 'Day 6' })}>Second</button>
          <button
            onClick={zoom.back}
            disabled={!zoom.canGoBack}
          >
            Back
          </button>
          <LineChart.Root
            aria-label='Users'
            data={data}
            index={index}
            series={series}
            zoom={zoom}
          >
            <LineChart.Plot />
            <Chart.Overview />
          </LineChart.Root>
        </>
      );
    }
    render(<Panning />);
    await userEvent.click(screen.getByText('First'));
    await userEvent.click(screen.getByText('Second'));
    const slider = await screen.findByRole('slider');
    slider.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(slider).toHaveAttribute('aria-valuetext', 'Day 2 – Day 5');
    await userEvent.keyboard('{ArrowLeft}');
    await userEvent.click(screen.getByText('Back'));
    expect(slider).toHaveAttribute('aria-valuetext', 'Day 2 – Day 5');
    await userEvent.click(screen.getByText('Second'));
    slider.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await userEvent.click(screen.getByText('Back'));
    expect(slider).toHaveAttribute('aria-valuetext', 'Day 1 – Day 8');
    expect(screen.getByText('Back')).toBeDisabled();
  });

  it('applies successive zoom commands in order before the next render', () => {
    const first = { start: 'a', end: 'e' };
    const second = { start: 'b', end: 'd' };
    const { result } = renderHook(() => Chart.useZoom());
    act(() => {
      result.current.setRange(first);
      result.current.reset();
    });
    expect(result.current.range).toBeNull();

    act(() => {
      result.current.setRange(first);
      result.current.setRange(second);
      result.current.setRange({ start: 'c', end: 'e' }, { replace: true });
      result.current.back();
    });
    expect(result.current.range).toEqual(first);
    expect(result.current.canGoBack).toBe(false);
  });

  it('clears controlled history when reset and reselect return to the same range', () => {
    const selected = { start: 'b', end: 'd' };
    const { result } = renderHook(() => {
      const [range, setRange] = useState<ChartRange | null>({ start: 'a', end: 'e' });
      return Chart.useZoom({ range, onRangeChange: setRange });
    });
    act(() => result.current.setRange(selected));
    expect(result.current.canGoBack).toBe(true);
    act(() => {
      result.current.reset();
      result.current.setRange(selected);
    });
    expect(result.current.range).toEqual(selected);
    expect(result.current.canGoBack).toBe(false);
  });

  it('keeps history when a controlled parent ignores reset and reselect', () => {
    const selected = { start: 'b', end: 'd' };
    const { result, rerender } = renderHook((range: ChartRange) => Chart.useZoom({ range }), {
      initialProps: { start: 'a', end: 'e' },
    });
    act(() => result.current.setRange(selected));
    rerender(selected);
    expect(result.current.canGoBack).toBe(true);
    act(() => {
      result.current.reset();
      result.current.setRange(selected);
    });
    rerender({ ...selected });
    expect(result.current.canGoBack).toBe(true);
  });

  it('preserves history when a parent accepts batched ranges in separate renders', () => {
    const first = { start: 'b', end: 'e' };
    const second = { start: 'c', end: 'd' };
    const onRangeChange = vi.fn();
    const { result, rerender } = renderHook((range: ChartRange) => Chart.useZoom({ range, onRangeChange }), {
      initialProps: { start: 'a', end: 'f' },
    });
    act(() => {
      result.current.setRange(first);
      result.current.setRange(second);
    });
    rerender(first);
    expect(result.current.canGoBack).toBe(true);
    rerender(second);
    expect(result.current.canGoBack).toBe(true);
    act(() => result.current.back());
    expect(onRangeChange).toHaveBeenLastCalledWith(first);
  });

  it('discards requests before a controlled reset that returns to null', () => {
    const initialProps: { range: ChartRange | null } = { range: null };
    const { result, rerender } = renderHook(({ range }) => Chart.useZoom({ range }), { initialProps });
    act(() => {
      result.current.setRange({ start: 'a', end: 'c' });
      result.current.setRange({ start: 'b', end: 'c' });
      result.current.reset();
    });
    rerender({ range: { start: 'b', end: 'c' } });
    expect(result.current.canGoBack).toBe(false);
  });

  it('reports batched requests without committing a controlled range', () => {
    const onRangeChange = vi.fn();
    const { result } = renderHook(() => Chart.useZoom({ range: null, onRangeChange }));
    const range = { start: 'a', end: 'c' };
    act(() => {
      result.current.setRange(range);
      result.current.setRange({ ...range });
      result.current.reset();
    });
    expect(onRangeChange.mock.calls).toEqual([[range], [null]]);
    expect(result.current.range).toBeNull();
    expect(result.current.canGoBack).toBe(false);
  });

  it('waits for a controlled range to be accepted and reports resets', async () => {
    const onRangeChange = vi.fn();
    function Controlled({ end }: { end: string }) {
      const zoom = Chart.useZoom({ range: { start: 'a', end }, onRangeChange });
      return (
        <>
          <button onClick={() => zoom.setRange({ start: 'a', end: 'c' })}>Choose</button>
          <button
            onClick={zoom.back}
            disabled={!zoom.canGoBack}
          >
            Back
          </button>
          <button onClick={zoom.reset}>Reset</button>
          <output>{zoom.range?.end}</output>
        </>
      );
    }
    const view = render(<Controlled end='d' />);
    await userEvent.click(screen.getByText('Choose'));
    expect(onRangeChange).toHaveBeenCalledWith({ start: 'a', end: 'c' });
    expect(screen.getByText('d')).toBeVisible();
    expect(screen.getByText('Back')).toBeDisabled();
    view.rerender(<Controlled end='c' />);
    await userEvent.click(screen.getByText('Back'));
    expect(onRangeChange).toHaveBeenLastCalledWith({ start: 'a', end: 'd' });
    await userEvent.click(screen.getByText('Reset'));
    expect(onRangeChange).toHaveBeenLastCalledWith(null);
    view.rerender(<Controlled end='c' />);
    expect(screen.getByText('Back')).toBeEnabled();
    view.rerender(<Controlled end='e' />);
    expect(screen.getByText('Back')).toBeDisabled();
    view.rerender(<Controlled end='d' />);
    expect(screen.getByText('Back')).toBeDisabled();
  });

  it('keeps endpoints by key through a data refresh and shows all rows when an endpoint disappears', async () => {
    function Range({ rows }: { rows: number[] }) {
      const zoom = Chart.useZoom({ defaultRange: { start: '2', end: '4' } });
      return (
        <LineChart.Root
          aria-label='Rows'
          data={rows}
          index={String}
          series={series}
          zoom={zoom}
        >
          <LineChart.Plot />
          <Chart.Overview />
        </LineChart.Root>
      );
    }
    const view = render(<Range rows={[1, 2, 3, 4, 5]} />);
    expect(await screen.findByRole('slider')).toHaveValue('1');
    view.rerender(<Range rows={[0, 1, 2, 3, 4, 5]} />);
    expect(screen.getByRole('slider')).toHaveValue('2');
    view.rerender(<Range rows={[0, 1, 2, 3]} />);
    expect(screen.queryByRole('slider')).toBeNull();
    view.rerender(<Range rows={[1, 2, 3, 4, 5]} />);
    expect(screen.getByRole('slider')).toHaveValue('1');
  });
});
