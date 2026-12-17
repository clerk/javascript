import { describe, expectTypeOf, test } from 'vitest';

import type { BarChartInstance, LineChartInstance } from '.';
import type { useChartInstance } from './internal/use-chart-instance';
import type { ChartRootProps, ChartTooltipProps } from './parts';
import type { ChartActive, ChartCategory, ChartInstance, ChartSelection } from './types';

// A donut sketched in types only, to prove the shared contract fits a chart type before its folder
// exists. Its categories are slices with no value axis, and it selects a category and nothing else.

type Row = Readonly<{ date: string; users: number }>;

type DonutChartInstance = ChartInstance<ChartActive<Row>, ChartSelection>;

describe('other chart types on the shared contract', () => {
  test('the engine builds an instance without a value axis, which the chart type adds', () => {
    expectTypeOf<ReturnType<typeof useChartInstance<ChartSelection, ChartActive<Row>, ChartCategory>>>().toEqualTypeOf<
      ChartInstance<ChartActive<Row>, ChartSelection>
    >();
    expectTypeOf<ChartInstance>().not.toHaveProperty('scaleY');
    expectTypeOf<BarChartInstance<Row>['scaleY']>().toEqualTypeOf<(value: number) => number>();
  });

  test('Chart.Root takes a line chart, a donut and a bar chart without a cast', () => {
    expectTypeOf<LineChartInstance<Row>>().toExtend<ChartRootProps['chart']>();
    expectTypeOf<DonutChartInstance>().toExtend<ChartRootProps['chart']>();
    expectTypeOf<BarChartInstance<Row>>().toExtend<ChartRootProps['chart']>();
  });

  test('the chart a shared part holds cannot select', () => {
    expectTypeOf<ChartRootProps['chart']['select']>().parameter(0).toBeNever();
  });

  test('a tooltip anchor has sides and no center, so a reader of the old center fails to compile', () => {
    expectTypeOf<NonNullable<ChartInstance['tooltipAnchor']>>().toHaveProperty('left');
    expectTypeOf<NonNullable<ChartInstance['tooltipAnchor']>>().not.toHaveProperty('x');
  });

  test('a line tooltip reads its rows', () => {
    expectTypeOf<ChartTooltipProps<ChartActive<Row>>['children']>().parameter(0).toEqualTypeOf<ChartActive<Row>>();
  });
});
