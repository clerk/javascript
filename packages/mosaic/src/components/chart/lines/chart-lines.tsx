'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import {
  Chart as Primitive,
  type ChartLineItem,
  type ChartLinesProps as PrimitiveChartLinesProps,
} from '../../../primitives/chart';
import { useRequiredContext } from '../../../primitives/utils/context';
import type { MosaicElementProps, MosaicStyleProps } from '../../../props';
import { mergeStyleProps, themeProps } from '../../../props';
import { ChartYLine } from '../chart-parts';
import { resolveChartColor } from '../chart-series';
import { ChartPlotContext } from '../internal/chart-style';
import { lineStyles } from './chart-lines.styles';

const DOT_RADIUS = 3.5;

export type ChartLinesProps = Omit<PrimitiveChartLinesProps, 'className' | 'style'> & MosaicStyleProps;

/**
 * Draws the lines above the cursor, over a quiet zero line. The first series paints on top. Children
 * replace both.
 */
export const ChartLines = React.forwardRef<SVGSVGElement, ChartLinesProps>(function ChartLines(
  { children, xstyle, ...rest },
  ref,
) {
  return (
    <Primitive.Lines
      ref={ref}
      {...mergeStyleProps(themeProps('chart-lines'), stylex.props(lineStyles.lines, xstyle), rest)}
    >
      {children ??
        (lines => (
          <>
            <ChartYLine
              value={0}
              xstyle={lineStyles.zeroLine}
            />
            {[...lines].reverse().map(line => (
              <ChartLine
                key={line.key}
                line={line}
              />
            ))}
          </>
        ))}
    </Primitive.Lines>
  );
});

export interface ChartLineProps extends Omit<MosaicElementProps<'g'>, 'children'> {
  /** An entry from the `LineChart.Lines` children function. */
  line: ChartLineItem;
}

/**
 * One series: its line, and a dot at the selected value, at a value with no neighbour and where the
 * line stops before the last period.
 */
export const ChartLine = React.forwardRef<SVGGElement, ChartLineProps>(function ChartLine(
  { line, xstyle, ...rest },
  ref,
) {
  const { style } = useRequiredContext(ChartPlotContext, 'Plot');
  const series = style.legend.find(item => item.key === line.key);
  const dashed = series?.swatch === 'dashed';
  return (
    <g
      ref={ref}
      {...mergeStyleProps(
        themeProps('chart-line', { series: line.key, dashed }),
        stylex.props(
          lineStyles.line,
          series && lineStyles.color(resolveChartColor(series.color)),
          dashed && lineStyles.dashed,
          xstyle,
        ),
        rest,
      )}
    >
      <Primitive.Line line={line} />
      {line.dots.map(dot => (
        <Primitive.Dot
          key={dot.key}
          dot={dot}
          r={DOT_RADIUS}
          {...mergeStyleProps(themeProps('chart-dot'), stylex.props(lineStyles.dot))}
        />
      ))}
    </g>
  );
});
