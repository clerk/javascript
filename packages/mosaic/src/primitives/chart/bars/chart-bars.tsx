'use client';

import React from 'react';

import { type ComponentProps, type DefaultProps, mergeProps, useRender } from '../../utils';
import { useRequiredContext } from '../../utils/context';
import { ChartContext, hasArea } from '../chart-context';
import {
  type BarState,
  type BarStyleElement,
  getBarPaletteSnapshot,
  getProjectionOutlineSnapshot,
  paintStackedBarCanvas,
  subscribeToBarClass,
} from './bar-canvas';
import { CanvasRenderError } from './bar-canvas-error';
import { assertBarChart, BAR_LAYOUT, BarsContext } from './bar-context';
import { fitProjectionToBar, projectStackedBarMarks } from './bar-layout';

export type ChartBarsProps = ComponentProps<'div'>;

const PREFERS_DARK = '(prefers-color-scheme: dark)';

/** A theme can switch through any attribute on an ancestor; the palette snapshot ignores the rest. */
function subscribeToTheme(bar: Element | null, onChange: () => void) {
  if (!bar) {
    return () => {};
  }
  const observer = new MutationObserver(onChange);
  for (let element = bar.parentElement; element; element = element.parentElement) {
    observer.observe(element, { attributes: true });
  }
  const query = window.matchMedia(PREFERS_DARK);
  query.addEventListener('change', onChange);
  return () => {
    observer.disconnect();
    query.removeEventListener('change', onChange);
  };
}

/** The outline repaints on a class change and on a theme change, like the bars. */
function subscribeToPartStyle(element: Element | null, onChange: () => void) {
  if (!element) {
    return () => {};
  }
  const observer = new MutationObserver(onChange);
  observer.observe(element, { attributes: true, attributeFilter: ['class'] });
  const unsubscribeFromTheme = subscribeToTheme(element, onChange);
  return () => {
    observer.disconnect();
    unsubscribeFromTheme();
  };
}

const getServerSnapshot = () => '';

export const ChartBars = React.forwardRef<HTMLDivElement, ChartBarsProps>(function ChartBars(props, ref) {
  const { children, render, ...otherProps } = props;
  const { chart, ariaLabel } = useRequiredContext(ChartContext, 'Chart.Root');
  assertBarChart(chart, 'Bars');
  const layout = chart[BAR_LAYOUT];
  const { size, categories, scaleY } = chart;
  const { prepared, isBarActive, projection: projectedBar, bar, geometry, pixelRatio } = layout;
  const [canvas, setCanvas] = React.useState<HTMLCanvasElement | null>(null);
  const [canvasError, setCanvasError] = React.useState<CanvasRenderError | null>(null);
  const [projectionOutline, setProjectionOutline] = React.useState<BarStyleElement | null>(null);
  const barClass = React.useSyncExternalStore(
    React.useCallback((onChange: () => void) => subscribeToBarClass(bar, onChange), [bar]),
    () => bar?.getAttribute('class') ?? '',
    getServerSnapshot,
  );
  const marks = React.useMemo(
    () => projectStackedBarMarks({ prepared, categories, scaleY }, geometry, pixelRatio),
    [categories, geometry, pixelRatio, prepared, scaleY],
  );
  const projection = React.useMemo(
    () => fitProjectionToBar(projectedBar, geometry, pixelRatio),
    [geometry, pixelRatio, projectedBar],
  );
  const paletteStates = React.useMemo(() => {
    const states: BarState[] = projection ? [{ projection: true }] : [];
    for (const seriesKey of new Set(marks.map(mark => mark.seriesKey))) {
      states.push({ seriesKey });
      if (isBarActive) {
        states.push({ seriesKey, inactive: true });
      }
    }
    return states;
  }, [isBarActive, marks, projection]);
  const palette = React.useSyncExternalStore(
    React.useCallback((onChange: () => void) => subscribeToTheme(bar, onChange), [bar]),
    () => getBarPaletteSnapshot(bar, paletteStates),
    getServerSnapshot,
  );
  const outlineStyle = React.useSyncExternalStore(
    React.useCallback((onChange: () => void) => subscribeToPartStyle(projectionOutline, onChange), [projectionOutline]),
    () => getProjectionOutlineSnapshot(projectionOutline),
    getServerSnapshot,
  );
  const barsContext = React.useMemo(() => ({ setProjectionOutline }), []);

  React.useLayoutEffect(() => {
    if (!canvas || !hasArea(size)) {
      return;
    }
    paintStackedBarCanvas({ canvas, marks, projection, size, pixelRatio, isBarActive, bar, projectionOutline });
    const onContextLost = () => {
      setCanvasError(new CanvasRenderError('Canvas 2D context was lost', null));
    };
    canvas.addEventListener('contextlost', onContextLost);
    return () => canvas.removeEventListener('contextlost', onContextLost);
    // `barClass`, `palette` and `outlineStyle` are not read here: they change the computed styles the paint reads from the DOM.
  }, [
    bar,
    barClass,
    canvas,
    isBarActive,
    marks,
    outlineStyle,
    palette,
    pixelRatio,
    projection,
    projectionOutline,
    size,
  ]);

  const ownProps = {
    style: { position: 'absolute', inset: 0 },
    children: (
      <>
        <canvas
          ref={setCanvas}
          role='img'
          aria-label={ariaLabel}
          style={{ position: 'absolute', inset: 0, display: 'block', pointerEvents: 'none' }}
        />
        <svg
          width={size.width}
          height={size.height}
          aria-hidden='true'
          style={{ position: 'absolute', inset: 0, display: 'block', overflow: 'visible' }}
        >
          <BarsContext.Provider value={barsContext}>{children}</BarsContext.Provider>
        </svg>
      </>
    ),
  } satisfies DefaultProps<'div'>;

  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    enabled: hasArea(size),
    props: mergeProps<'div'>(ownProps, otherProps),
  });

  if (canvasError) {
    throw canvasError;
  }
  return element;
});
