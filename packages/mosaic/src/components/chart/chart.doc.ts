import type { ComponentDoc } from '../../docs-schema';
import type { BarChartRootProps } from './bars/bar-chart-root';
import type { ChartBarProps, ChartBarsProps, ChartProjectionOutlineProps } from './bars/chart-bars';
import type { ChartLegendProps, ChartTooltipContentProps } from './chart';
import type {
  ChartGridProps,
  ChartTooltipProps,
  ChartXAxisProps,
  ChartXTickProps,
  ChartYAxisProps,
  ChartYLineProps,
  ChartYTickProps,
} from './chart-parts';
import type { ChartPlotProps } from './chart-root';

export default {
  name: 'BarChart',
  description:
    'A styled stacked bar chart on the headless `Chart` primitive. `BarChart.Root` takes rows, a category key and series that each name a color. With no children it draws the whole chart: the legend, a dotted grid, the bars with their projection and zero line, both axes, and a tooltip with one row per series behind a hover band. Children replace that layout: `BarChart.Legend` goes anywhere, and `BarChart.Plot` holds the drawn layers. Each axis reserves its own room beside the plot. The chart sets each series color, reflects `data-chart` and `data-state` (`ready`, `empty` or `error`), shows the empty state and offers a retry when the Canvas fails. A series color is a palette slot `1` to `6`, which reads `--cl-color-chart-<n>`, or any CSS color. The default slots are grays mixed from `--cl-color-neutral`. Its styles and palette ship in `@clerk/mosaic/chart.css`, not `styles.css`. Import that sheet into the same cascade layer as `styles.css`.',
  useFor: [
    'a stacked bar chart over a category or time axis',
    'bars with values above and below zero, such as sign-ups and churn',
    'a chart that dims every bar but the selected period or series',
    'a projected total for the current period',
    'a chart legend in a row beside an action, such as Export',
    'a preview chart without a tooltip or an axis',
    'a custom chart tooltip with a total, a change badge or a banner',
  ],
  keywords: [
    'chart',
    'bar chart',
    'stacked bars',
    'graph',
    'data viz',
    'legend',
    'tooltip',
    'projection',
    'series',
    'palette',
    'swatch',
  ],
  practices: [
    {
      do: true,
      text: 'Start from `<BarChart.Root />` with no children. Add children only to change the layout, and write the `BarChart.Plot` layers in paint order: `BarChart.Grid`, `BarChart.Bars`, `BarChart.YAxis`, `BarChart.XAxis`, then `BarChart.Tooltip` last.',
    },
    {
      do: true,
      text: 'Define `series` and `index` at module level or memoize them. A new array or function prepares the stacks again.',
    },
    { do: true, text: 'Give every series a `color`: a palette slot `1` to `6`, or a CSS color with meaning.' },
    {
      do: true,
      text: 'Assign palette slots in order. Avoid slot 2 beside 4, 2 beside 6 and 3 beside 5 in one stack: those pairs are close for some color-blind readers.',
    },
    {
      do: true,
      text: 'Fold anything past eight series into one "Other" series. The chart throws on a ninth series and on a repeated key.',
    },
    {
      do: true,
      text: 'Leave out `BarChart.Tooltip` for a decorative chart, such as a preview. It then takes no focus.',
    },
    {
      do: true,
      text: 'Render a `Skeleton` with the same `height` while the data loads. The chart has no loading state.',
    },
    {
      do: false,
      text: 'Recolor a series from CSS. `cl-chart-bar` carries a position, not your key; change `series[i].color` or a `--cl-color-chart-<n>` token.',
    },
    { do: false, text: 'Use the status colors for series. They mean success, failure and warning.' },
  ],
  parts: {
    'BarChart.Root': {
      description:
        'A column (`cl-chart`) of the legend and the plot. Carries `data-chart="bar"` and `data-state`, and sets `--_cl-chart-series-<i>` for each series.',
      slot: 'cl-chart',
      props: {
        data: { type: 'readonly TDatum[]', doc: 'The rows, one per category.' },
        index: {
          type: '(datum: TDatum, index: number) => string',
          doc: 'Returns a unique, stable category key. Define it at module level or memoize it.',
        },
        series: {
          type: 'readonly ChartSeries<TDatum>[]',
          doc: 'Stack order, bottom first: `{ key, label, color, value, description? }`. Define it at module level or memoize it.',
        },
        'aria-label': { type: 'string', doc: 'Names the chart for assistive technology.' },
        highlight: {
          type: 'BarChartHighlight | null',
          doc: '`{ category?, section?, series? }`. Keeps the matching bars at full strength and dims the rest.',
        },
        projection: {
          type: 'BarChartProjection',
          doc: '`{ category, value, label?, description? }`. A projected total for the row with that category key. `label` names it in the legend and tooltip.',
        },
        tooltip: {
          type: '(tooltip: ChartTooltipData<ActiveBar<TDatum>>) => React.ReactNode',
          doc: 'Renders the tooltip body from `{ active, heading, metrics, rows }`. Return null to hide it.',
          default: '`BarChart.TooltipContent` with the heading, metrics and rows',
        },
        zoom: {
          type: 'ChartZoom',
          doc: 'Pass the result of `Chart.useZoom()` to zoom horizontally. Share it across charts with the same ordered category keys. Place your own buttons beside the chart.',
        },
        onActivate: {
          type: '(active: ActiveBar<TDatum>, event) => void',
          doc: 'Called on click, Enter or Space. Makes the plot a button.',
        },
        formatValue: {
          type: "(value: number, place: 'axis' | 'tooltip') => string",
          doc: 'Formats a value for an axis tick or a tooltip row and announcement.',
        },
        formatCategory: {
          type: "(key: string, place: 'axis' | 'tooltip') => string",
          doc: 'Formats a category key.',
          default: 'a UTC date key as a date, any other key as is',
        },
        margin: {
          type: 'Partial<ChartMargin>',
          doc: 'Overrides the room around the plot. Each axis reserves its own by default.',
        },
        height: { type: 'number | string', doc: 'Total height, legend included.', default: '320' },
        renderEmptyState: {
          type: '() => React.ReactNode',
          doc: 'Replaces the default `EmptyState` shown when the chart has no rows.',
        },
        onRenderError: {
          type: '(error: Error) => void',
          doc: 'Called when the Canvas fails to paint, before the built-in retry appears.',
        },
        children: {
          type: 'React.ReactNode',
          doc: 'The layout: `BarChart.Legend`, `BarChart.Plot` and anything beside them.',
          default: 'the legend from two entries, then `BarChart.Plot`',
        },
      },
    },
    'BarChart.Plot': {
      description:
        'The plot area (`cl-chart-plot-area`), which takes the height the column leaves and holds the headless root (`cl-chart-plot`). Covers the plot with `cl-chart-empty` without rows, and with `cl-chart-error`, a negative `Banner` with a retry, when the Canvas fails.',
      slot: 'cl-chart-plot-area',
      props: {
        children: {
          type: 'React.ReactNode',
          doc: 'The drawn layers, in paint order.',
          default: '`BarChart.Grid`, `BarChart.Bars`, `BarChart.YAxis`, `BarChart.XAxis` and `BarChart.Tooltip`',
        },
      },
    },
    'BarChart.Legend': {
      description:
        'A `ul` of swatch and label pairs. Inside a chart it lists the chart series top to bottom as the bars draw (the stack above zero from its top, then the series with no positive value from the zero line down), then a labelled projection as a dashed entry, wherever the layout places it. Elsewhere it takes `items`, such as beside a skeleton. Each item is `cl-chart-legend-item` with `data-series`, and `data-described` when it has a description, which makes it a focusable tooltip trigger. Swatches are `cl-chart-swatch` with `data-swatch`.',
      slot: 'cl-chart-legend',
      props: {
        items: {
          type: 'readonly ChartLegendItem[]',
          doc: 'The entries, in order: `{ key, label, color, description?, swatch? }`. A `ChartSeries` fits as is.',
          default: "the chart's series and projection",
        },
        children: {
          type: '(item: ChartLegendItem) => React.ReactNode',
          doc: 'Renders an item label. The swatch stays.',
          default: 'item.label',
        },
      },
    },
    'BarChart.Grid': {
      description: 'Dotted lines (`cl-chart-grid-line`) at the Y ticks, below the bars.',
      slot: 'cl-chart-grid',
      props: {
        children: {
          type: '(ticks: readonly ChartTick[]) => React.ReactNode',
          doc: 'Replaces the dotted lines.',
        },
      },
    },
    'BarChart.YLine': {
      description: 'A solid line at a Y value, such as the zero line inside `BarChart.Bars`.',
      slot: 'cl-chart-y-line',
      props: {
        value: { type: 'number', doc: 'The value on the Y axis the line marks.' },
      },
    },
    'BarChart.Bars': {
      description:
        'Paints the bars on Canvas above the cursor, so the hover band shows only in the gaps. Without children it renders `BarChart.Bar`, `BarChart.ProjectionOutline` and a zero `BarChart.YLine`.',
      slot: 'cl-chart-bars',
    },
    'BarChart.Bar': {
      description:
        'The hidden element the Canvas reads. Its `color` is the series color, an opaque mix toward `--cl-color-surface` under `data-inactive` that keeps 40% of it; its `max-width`, `row-gap` and corner radii set the bar geometry.',
      slot: 'cl-chart-bar',
    },
    'BarChart.ProjectionOutline': {
      description:
        "A dashed outline around the projected total. The Canvas paints it from this hidden element's `stroke`, `stroke-width` and `stroke-dasharray`.",
      slot: 'cl-chart-projection-outline',
    },
    'BarChart.YAxis': {
      description: 'Value labels beside the plot, left out while the chart has no rows.',
      slot: 'cl-chart-y-axis',
      props: {
        format: {
          type: '(value: number) => React.ReactNode',
          doc: 'Formats a tick value.',
          default: "the chart's `formatValue(value, 'axis')`",
        },
        children: {
          type: '(ticks: readonly ChartYTickItem[]) => React.ReactNode',
          doc: 'Replaces the labels, usually with one `BarChart.YTick` per entry.',
        },
      },
    },
    'BarChart.YTick': {
      description: 'One value label, in the secondary color with tabular figures.',
      slot: 'cl-chart-y-tick',
      props: { tick: { type: 'ChartYTickItem', doc: 'An entry from the `BarChart.YAxis` children function.' } },
    },
    'BarChart.XAxis': {
      description: 'Category labels below the plot.',
      slot: 'cl-chart-x-axis',
      props: {
        ticks: {
          type: "'category' | 'calendar'",
          doc: '`category` thins labels to fit. `calendar` labels calendar boundaries, and needs UTC date keys.',
          default: "'category'",
        },
        format: {
          type: '(value: string) => string | null',
          doc: 'Returns the label for a category key, or null to omit it.',
          default: "the chart's `formatCategory(key, 'axis')`",
        },
        children: {
          type: '(ticks: readonly XTick[]) => React.ReactNode',
          doc: 'Replaces the labels, usually with one `BarChart.XTick` per entry.',
        },
      },
    },
    'BarChart.XTick': {
      description: 'One category label. Takes the foreground color under `data-active`.',
      slot: 'cl-chart-x-tick',
      props: { tick: { type: 'XTick', doc: 'An entry from the `BarChart.XAxis` children function.' } },
    },
    'BarChart.Tooltip': {
      description:
        "Pointer and keyboard selection (`cl-chart-selection`), with a focus ring and a pointer cursor when the chart has `onActivate`, the hover band behind the bars (`cl-chart-cursor`), and the tooltip surface for the selected period, fading in and out. The body is what the chart's `tooltip` prop renders.",
      slot: 'cl-chart-tooltip',
      props: {
        cursor: { type: 'boolean', doc: 'Draws the hover band behind the bars.', default: 'true' },
        side: { type: "'left' | 'right'", doc: 'The side tried first.', default: "'right'" },
        sideOffset: { type: 'number', doc: 'Gap in px between the selected bar and the tooltip.', default: '4' },
        collisionPadding: { type: 'number', doc: 'Space in px kept from the boundary edges.', default: '8' },
        collisionBoundary: {
          type: 'React.RefObject<HTMLElement | null>',
          doc: 'Element the tooltip stays inside.',
          default: 'the chart',
        },
        pinned: {
          type: 'boolean',
          doc: 'Pins the tooltip to the top left of the boundary, where it can cover the selection.',
          default: 'false',
        },
      },
    },
    'BarChart.TooltipContent': {
      description:
        'The body of a chart tooltip (`cl-chart-tooltip-content`): a heading row (`cl-chart-tooltip-heading`), metrics (`cl-chart-tooltip-metric`), one row per series (`cl-chart-tooltip-row` with `data-series`) and a footer (`cl-chart-tooltip-footer`) that wraps to the width the heading and rows set, so a long `Banner` never widens the tooltip. Values use tabular figures in the foreground color; labels use the secondary color.',
      slot: 'cl-chart-tooltip-content',
      props: {
        heading: { type: 'ReactNode', doc: 'The period or category the tooltip describes.' },
        trailing: { type: 'ReactNode', doc: 'Sits at the end of the heading row, such as a change `Badge`.' },
        metrics: {
          type: 'readonly ChartTooltipMetric[]',
          doc: 'Summary rows, `{ label, value }`, above the series rows.',
          default: '[]',
        },
        rows: {
          type: 'readonly ChartTooltipRow[]',
          doc: 'One row per series: `{ key, label, color, value, swatch? }`, with `value` already formatted.',
          default: '[]',
        },
        footer: { type: 'ReactNode', doc: 'Sits below the rows, such as a `Banner`, and wraps to their width.' },
      },
    },
  },
  examples: [
    {
      title: 'A stacked bar chart',
      code: `
const series: ChartSeries<Row>[] = [
  { key: 'signups', label: 'Sign-ups', color: 1, value: row => row.signups },
  { key: 'churned', label: 'Churned', color: 3, value: row => row.churned },
];

<BarChart.Root aria-label='Weekly growth' data={rows} index={getWeek} series={series} />
`,
    },
    {
      title: 'A highlight and a projection',
      code: `
<BarChart.Root
  aria-label='Weekly growth'
  data={rows}
  index={getWeek}
  series={series}
  highlight={{ category: '2026-02-02', section: 'positive' }}
  projection={{ category: '2026-02-09', value: 95, label: 'Projected' }}
/>
`,
    },
    {
      title: 'A tooltip with a total',
      code: `
<BarChart.Root
  aria-label='Weekly growth'
  data={rows}
  index={getWeek}
  series={series}
  tooltip={({ active, ...content }) => (
    <BarChart.TooltipContent
      {...content}
      metrics={[...content.metrics, { label: 'Total', value: active.datum.signups + active.datum.returning }]}
    />
  )}
/>
`,
    },
    {
      title: 'A legend beside an action, without a Y axis',
      code: `
<BarChart.Root aria-label='Weekly sign-ups' data={rows} index={getWeek} series={series}>
  <header>
    <BarChart.Legend />
    <Button variant='outline'>Export</Button>
  </header>
  <BarChart.Plot>
    <BarChart.Grid />
    <BarChart.Bars />
    <BarChart.XAxis ticks='calendar' />
    <BarChart.Tooltip />
  </BarChart.Plot>
</BarChart.Root>
`,
    },
  ],
  related: ['LineChart', 'Tooltip', 'EmptyState'],
} satisfies ComponentDoc<{
  'BarChart.Root': BarChartRootProps<unknown>;
  'BarChart.Plot': ChartPlotProps;
  'BarChart.Legend': ChartLegendProps;
  'BarChart.Grid': ChartGridProps;
  'BarChart.YLine': ChartYLineProps;
  'BarChart.Bars': ChartBarsProps;
  'BarChart.Bar': ChartBarProps;
  'BarChart.ProjectionOutline': ChartProjectionOutlineProps;
  'BarChart.YAxis': ChartYAxisProps;
  'BarChart.YTick': ChartYTickProps;
  'BarChart.XAxis': ChartXAxisProps;
  'BarChart.XTick': ChartXTickProps;
  'BarChart.Tooltip': ChartTooltipProps;
  'BarChart.TooltipContent': ChartTooltipContentProps;
}>;
