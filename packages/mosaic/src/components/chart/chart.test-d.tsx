import { expectTypeOf, test } from 'vitest';

import { type ActiveBar, BarChart, type ChartActive, type ChartSeries, type ChartTooltipData, LineChart } from '.';

type Energy = { week: string; solar: number };
type Growth = { week: string; signups: number };

const energy: Energy[] = [{ week: 'W1', solar: 18 }];
const sources: ChartSeries<Energy>[] = [{ key: 'solar', label: 'Solar', color: 5, value: row => row.solar }];
const growth: ChartSeries<Growth>[] = [{ key: 'signups', label: 'Sign-ups', color: 1, value: row => row.signups }];
const getWeek = (row: Energy) => row.week;

test('a series names its color: a palette slot or a CSS color', () => {
  const custom: ChartSeries<Energy> = {
    key: 'grid',
    label: 'Grid',
    color: 'var(--overview-grid)',
    value: row => row.solar,
  };
  void custom;
  // @ts-expect-error A color is required. There is no default by position.
  const missing: ChartSeries<Energy> = { key: 'solar', label: 'Solar', value: row => row.solar };
  // @ts-expect-error The palette has six slots.
  const seventh: ChartSeries<Energy> = { key: 'solar', label: 'Solar', color: 7, value: row => row.solar };
  // @ts-expect-error A bare keyword is not a chart color.
  const keyword: ChartSeries<Energy> = { key: 'solar', label: 'Solar', color: 'violet', value: row => row.solar };
  void [missing, seventh, keyword];
});

test('series read rows of the chart type', () => {
  void (
    <BarChart.Root
      aria-label='Energy'
      data={energy}
      index={getWeek}
      // @ts-expect-error A series reads rows of the chart's own type.
      series={growth}
    />
  );
});

test('the chart needs a name for assistive technology', () => {
  void (
    (
      // @ts-expect-error The chart needs a name for assistive technology.
      <BarChart.Root
        data={energy}
        index={getWeek}
        series={sources}
      />
    )
  );
});

test('the tooltip receives the typed active bar without a type argument', () => {
  void (
    <BarChart.Root
      aria-label='Energy'
      data={energy}
      index={getWeek}
      series={sources}
      tooltip={tooltip => {
        expectTypeOf(tooltip).toEqualTypeOf<ChartTooltipData<ActiveBar<Energy>>>();
        expectTypeOf(tooltip.active.datum.solar).toEqualTypeOf<number>();
        return (
          <BarChart.TooltipContent
            heading={tooltip.heading}
            rows={tooltip.rows}
          />
        );
      }}
    />
  );
});

test('the activate handler receives the typed active bar', () => {
  void (
    <BarChart.Root
      aria-label='Energy'
      data={energy}
      index={getWeek}
      series={sources}
      onActivate={bar => expectTypeOf(bar.datum).toEqualTypeOf<Energy>()}
    />
  );
});

test('a line chart takes the series of a bar chart and types its tooltip', () => {
  void (
    <LineChart.Root
      aria-label='Energy'
      data={energy}
      index={getWeek}
      series={sources}
      tooltip={tooltip => {
        expectTypeOf(tooltip).toEqualTypeOf<ChartTooltipData<ChartActive<Energy>>>();
        return tooltip.active.datum.solar;
      }}
    />
  );
});

test('a line chart draws no Canvas, so it takes no Canvas error handler', () => {
  void (
    <LineChart.Root
      aria-label='Energy'
      data={energy}
      index={getWeek}
      series={sources}
      // @ts-expect-error Only a bar chart paints on Canvas.
      onRenderError={() => {}}
    />
  );
});
