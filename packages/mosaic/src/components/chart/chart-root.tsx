'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useMessages } from '../../localization/context';
import { Chart as Primitive, type ChartInstance } from '../../primitives/chart';
import { useRequiredContext } from '../../primitives/utils/context';
import type { MosaicElementProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import { Banner } from '../banner';
import { Button } from '../button';
import { EmptyState } from '../empty-state';
import { ChartLegend } from './chart';
import { ChartGrid, ChartTooltip, ChartXAxis, ChartYAxis } from './chart-parts';
import { rootStyles } from './chart-root.styles';
import { ChartBrush, ZoomMarks } from './chart-zoom';
import {
  type ChartAxis,
  ChartPlotContext,
  type ChartStyle,
  ChartStyleContext,
  type ChartStyleContextValue,
} from './internal/chart-style';
import { seriesColors } from './internal/series.styles';
import { SERIES_SLOTS } from './internal/series-bridge';

/** `ready` once there is data to draw, `empty` without rows, `error` when painting failed. */
export type ChartState = 'ready' | 'empty' | 'error';

/** The props every styled chart type shares. */
export interface ChartFrameProps extends Omit<MosaicElementProps<'div'>, 'aria-label'> {
  /** Names the chart for assistive technology. */
  'aria-label': string;
  /**
   * Total height, legend included, so the legend wrapping never changes the footprint.
   *
   * @default 320
   */
  height?: number | string;
  /** Replaces the default `EmptyState` shown when the chart has no rows. */
  renderEmptyState?: () => React.ReactNode;
  /** Called when the Canvas fails to paint, before the built-in retry appears. */
  onRenderError?: (error: Error) => void;
  /**
   * The layout: `Legend`, `Plot` and anything beside them. Default: the legend when
   * there are two entries or more, then the plot
   */
  children?: React.ReactNode;
}

interface PlotState {
  renderError: Error | null;
  attempt: number;
  fail: (error: Error) => void;
  retry: () => void;
  renderEmptyState: (() => React.ReactNode) | undefined;
}

const PlotStateContext = React.createContext<PlotState | null>(null);

type FrameProps = ChartFrameProps &
  Readonly<{
    chart: ChartInstance;
    overview: React.ReactNode;
    disabled?: boolean;
    chartStyle: ChartStyle;
    registerAxis: (axis: ChartAxis) => () => void;
    forwardedRef: React.ForwardedRef<HTMLDivElement>;
  }>;

/**
 * The `cl-chart` root of a styled chart type: a column that sets each series color, reflects
 * `data-chart` and `data-state`, and gives its parts the chart.
 */
export function ChartFrame({
  chart,
  chartStyle: style,
  overview,
  disabled = false,
  registerAxis,
  forwardedRef,
  'aria-label': ariaLabel,
  height = 320,
  renderEmptyState,
  onRenderError,
  children,
  xstyle,
  ...rest
}: FrameProps) {
  const [renderError, setRenderError] = React.useState<Error | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const context = React.useMemo(
    (): ChartStyleContextValue => ({
      chart,
      style,
      ariaLabel,
      registerAxis,
      disabled,
      overview: renderError ? null : overview,
    }),
    [ariaLabel, chart, disabled, overview, registerAxis, renderError, style],
  );
  const plotState = React.useMemo(
    (): PlotState => ({
      renderError,
      attempt,
      fail: error => {
        onRenderError?.(error);
        setRenderError(error);
      },
      retry: () => {
        setRenderError(null);
        setAttempt(count => count + 1);
      },
      renderEmptyState,
    }),
    [attempt, onRenderError, renderEmptyState, renderError],
  );
  const state: ChartState = renderError ? 'error' : style.empty ? 'empty' : 'ready';
  const colorStyles = style.colors.flatMap((color, position) => {
    const slot = SERIES_SLOTS[position];
    return slot === undefined ? [] : [seriesColors[slot](color)];
  });

  return (
    <div
      ref={forwardedRef}
      {...mergeStyleProps(
        themeProps('chart', { chart: style.type, state }),
        stylex.props(
          reset.base,
          rootStyles.root,
          rootStyles.height(typeof height === 'number' ? `${height}px` : height),
          colorStyles,
          xstyle,
        ),
        rest,
      )}
    >
      <ChartStyleContext.Provider value={context}>
        <PlotStateContext.Provider value={plotState}>
          {children ?? (
            <>
              {style.legend.length > 1 ? <ChartLegend /> : null}
              <ChartPlot />
            </>
          )}
        </PlotStateContext.Provider>
      </ChartStyleContext.Provider>
    </div>
  );
}

export interface ChartPlotProps extends MosaicElementProps<'div'> {
  /** The layers drawn on the plot, in paint order. Default: grid, marks, both axes and the tooltip */
  children?: React.ReactNode;
}

/**
 * The plot area (`cl-chart-plot-area`): takes the height the column leaves and holds the drawn
 * layers on the headless root (`cl-chart-plot`). It shows the empty state without rows and offers a
 * retry when the Canvas fails.
 */
export const ChartPlot = React.forwardRef<HTMLDivElement, ChartPlotProps>(function ChartPlot(
  { children, xstyle, ...rest },
  ref,
) {
  const context = useRequiredContext(ChartStyleContext, 'Root');
  const { chart, ariaLabel, style } = context;
  const Marks = style.marks;
  const plotState = useRequiredContext(PlotStateContext, 'Root');
  const messages = useMessages('chart');
  const { renderError, attempt, fail, retry, renderEmptyState } = plotState;

  return (
    <div
      ref={ref}
      {...mergeStyleProps(themeProps('chart-plot-area'), stylex.props(rootStyles.plotArea, xstyle), rest)}
    >
      {renderError ? (
        <ChartOverlay slot='chart-error'>
          <Banner.Root
            color='negative'
            role='alert'
          >
            <Banner.Content>
              <Banner.Label>{messages.renderError}</Banner.Label>
            </Banner.Content>
            <Banner.Actions>
              <Button onClick={retry}>{messages.retry}</Button>
            </Banner.Actions>
          </Banner.Root>
        </ChartOverlay>
      ) : (
        <CanvasErrorBoundary
          key={attempt}
          onError={fail}
        >
          <ChartPlotContext.Provider value={context}>
            <Primitive.Root
              chart={chart}
              aria-label={ariaLabel}
              height='100%'
              {...mergeStyleProps(themeProps('chart-plot'), stylex.props(rootStyles.plot))}
            >
              {children ?? (
                <>
                  <ChartGrid />
                  {chart.zoom ? (
                    <ZoomMarks
                      chart={chart}
                      zoom={chart.zoom}
                    >
                      <Marks />
                    </ZoomMarks>
                  ) : (
                    <Marks />
                  )}
                  <ChartYAxis />
                  <ChartXAxis />
                  <ChartTooltip />
                  {chart.zoom ? <ChartBrush /> : null}
                </>
              )}
            </Primitive.Root>
          </ChartPlotContext.Provider>
          {style.empty ? (
            <ChartOverlay slot='chart-empty'>
              {renderEmptyState ? (
                renderEmptyState()
              ) : (
                <EmptyState.Root>
                  <EmptyState.Label>{messages.empty}</EmptyState.Label>
                </EmptyState.Root>
              )}
            </ChartOverlay>
          ) : null}
        </CanvasErrorBoundary>
      )}
    </div>
  );
});

/** Covers the plot, for the empty and error states. */
function ChartOverlay({ slot, children }: Readonly<{ slot: string; children: React.ReactNode }>) {
  return <div {...mergeStyleProps(themeProps(slot), stylex.props(rootStyles.overlay))}>{children}</div>;
}

interface CanvasErrorBoundaryProps {
  onError: (error: Error) => void;
  children: React.ReactNode;
}

/** Catches a lost or missing Canvas context. Any other error keeps propagating. */
class CanvasErrorBoundary extends React.Component<CanvasErrorBoundaryProps, { error: unknown }> {
  override state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  override componentDidCatch(error: unknown) {
    if (error instanceof Primitive.CanvasRenderError) {
      this.props.onError(error);
    }
  }

  override render() {
    const { error } = this.state;
    if (error === null) {
      return this.props.children;
    }
    if (error instanceof Primitive.CanvasRenderError) {
      return null;
    }
    // eslint-disable-next-line typescript/only-throw-error -- Rethrows what a child threw, unchanged, so the next boundary up handles it.
    throw error;
  }
}
