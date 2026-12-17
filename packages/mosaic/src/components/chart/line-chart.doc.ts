import type { ComponentDoc } from '../../docs-schema';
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
import type { ChartLineProps, ChartLinesProps } from './lines/chart-lines';
import type { LineChartRootProps } from './lines/line-chart-root';

export default {
  name: 'LineChart',
  description:
    'A styled line chart on the headless `Chart` primitive. `LineChart.Root` takes rows, a category key and series that each name a color, as `BarChart.Root` does. With no children it draws the whole chart: the legend, a dotted grid, one line per series over a zero line, both axes, and a tooltip with one row per series beside a rule at the selected period. A missing value leaves a gap, and a dot marks a value no line reaches. Children replace that layout: `LineChart.Legend` goes anywhere, and `LineChart.Plot` holds the drawn layers. Its styles and palette ship in `@clerk/mosaic/chart.css`, not `styles.css`. Import that sheet into the same cascade layer as `styles.css`.',
  useFor: [
    'a trend over time, such as active users by day',
    'several series compared over the same periods',
    'a rate or a duration with periods that have no value',
    'cohort retention, where recent cohorts have fewer periods',
    'a dashed goal or estimate beside measured values',
    'a sparkline in a table cell or a card',
    'a figure above a chart that follows the hovered period',
  ],
  keywords: [
    'chart',
    'line chart',
    'line graph',
    'graph',
    'data viz',
    'trend',
    'time series',
    'sparkline',
    'retention',
    'cohort',
    'goal line',
    'legend',
    'tooltip',
    'series',
    'palette',
  ],
  practices: [
    {
      do: true,
      text: 'Start from `<LineChart.Root />` with no children. Add children only to change the layout, and write the `LineChart.Plot` layers in paint order: `LineChart.Grid`, `LineChart.Lines`, `LineChart.YAxis`, `LineChart.XAxis`, then `LineChart.Tooltip` last.',
    },
    {
      do: true,
      text: 'Define `series` and `index` at module level or memoize them. A new array or function lays the lines out again.',
    },
    { do: true, text: 'Return `null` for a period with no value. A `0` draws the line down to zero.' },
    {
      do: true,
      text: 'Put the series that matters most first. It paints on top, and leads the legend and the tooltip.',
    },
    {
      do: true,
      text: 'Mark a goal with a `dashed` series, so the legend and the tooltip name it. A constant goal returns the same value for every row.',
    },
    {
      do: true,
      text: 'Leave out `LineChart.Tooltip` for a sparkline or a preview. The chart then takes no focus.',
    },
    {
      do: true,
      text: 'Render a `Skeleton` with the same `height` while the data loads. The chart has no loading state.',
    },
    { do: false, text: 'Use the status colors for series. They mean success, failure and warning.' },
    { do: false, text: 'Use a line for unordered categories. Use `BarChart` for those.' },
  ],
  parts: {
    'LineChart.Root': {
      description:
        'A column (`cl-chart`) of the legend and the plot. Carries `data-chart="line"` and `data-state`: `ready`, or `empty` without rows.',
      slot: 'cl-chart',
      props: {
        data: { type: 'readonly TDatum[]', doc: 'The rows, one per category, in order.' },
        index: {
          type: '(datum: TDatum, index: number) => string',
          doc: 'Returns a unique, stable category key. Define it at module level or memoize it.',
        },
        series: {
          type: 'readonly LineChartSeries<TDatum>[]',
          doc: 'One line each, the first on top: `{ key, label, color, value, description?, dashed? }`. A `ChartSeries` fits as is. Define it at module level or memoize it.',
        },
        'aria-label': { type: 'string', doc: 'Names the chart for assistive technology.' },
        tooltip: {
          type: '(tooltip: ChartTooltipData<ChartActive<TDatum>>) => React.ReactNode',
          doc: 'Renders the tooltip body from `{ active, heading, metrics, rows }`. Return null to hide it.',
          default: '`LineChart.TooltipContent` with the heading and rows',
        },
        onSelectionChange: {
          type: '(selection: ChartSelection | null) => void',
          doc: 'Called with `{ category }` as the hovered or focused period changes, and null when it clears.',
        },
        zoom: {
          type: 'ChartZoom',
          doc: 'Pass the result of `Chart.useZoom()` to zoom horizontally. Share it across charts with the same ordered category keys. Place your own buttons beside the chart.',
        },
        onActivate: {
          type: '(active: ChartActive<TDatum>, event) => void',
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
          doc: 'Overrides the room around the plot. Each axis reserves its own by default, and a side without one leaves room for a dot.',
        },
        height: { type: 'number | string', doc: 'Total height, legend included.', default: '320' },
        renderEmptyState: {
          type: '() => React.ReactNode',
          doc: 'Replaces the default `EmptyState` shown when the chart has no rows.',
        },
        children: {
          type: 'React.ReactNode',
          doc: 'The layout: `LineChart.Legend`, `LineChart.Plot` and anything beside them.',
          default: 'the legend from two series, then `LineChart.Plot`',
        },
      },
    },
    'LineChart.Plot': {
      description:
        'The plot area (`cl-chart-plot-area`), which takes the height the column leaves and holds the headless root (`cl-chart-plot`). Covers the plot with `cl-chart-empty` without rows.',
      slot: 'cl-chart-plot-area',
      props: {
        children: {
          type: 'React.ReactNode',
          doc: 'The drawn layers, in paint order.',
          default: '`LineChart.Grid`, `LineChart.Lines`, `LineChart.YAxis`, `LineChart.XAxis` and `LineChart.Tooltip`',
        },
      },
    },
    'LineChart.Legend': {
      description:
        'A `ul` of swatch and label pairs. Inside a chart it lists the series in order, wherever the layout places it, with a dashed swatch for a dashed series. Elsewhere it takes `items`, such as beside a skeleton. An item with a description is a focusable tooltip trigger.',
      slot: 'cl-chart-legend',
      props: {
        items: {
          type: 'readonly ChartLegendItem[]',
          doc: 'The entries, in order: `{ key, label, color, description?, swatch? }`. A `ChartSeries` fits as is.',
          default: "the chart's series",
        },
        children: {
          type: '(item: ChartLegendItem) => React.ReactNode',
          doc: 'Renders an item label. The swatch stays.',
          default: 'item.label',
        },
      },
    },
    'LineChart.Grid': {
      description: 'Dotted lines (`cl-chart-grid-line`) at the Y ticks, below the lines.',
      slot: 'cl-chart-grid',
      props: {
        children: {
          type: '(ticks: readonly ChartTick[]) => React.ReactNode',
          doc: 'Replaces the dotted lines.',
        },
      },
    },
    'LineChart.YLine': {
      description:
        'A thin, quiet line at a Y value, such as the zero line, inside `LineChart.Grid` or `LineChart.Lines`.',
      slot: 'cl-chart-y-line',
      props: {
        value: { type: 'number', doc: 'The value on the Y axis the line marks.' },
      },
    },
    'LineChart.Lines': {
      description:
        'An `svg` with `role="img"` that draws the lines above the cursor. Without children it renders a zero `LineChart.YLine` and one `LineChart.Line` per series, the first series last, so it paints on top.',
      slot: 'cl-chart-lines',
      props: {
        children: {
          type: '(lines: readonly ChartLineItem[]) => React.ReactNode',
          doc: 'Replaces the zero line and the lines, usually with one `LineChart.Line` per entry. Later entries paint on top.',
        },
      },
    },
    'LineChart.Line': {
      description:
        'One series: a monotone curve that breaks at a missing value and never passes a peak or a valley, with a dot (`cl-chart-dot`) at the selected value, at a value with no neighbour, and where the line stops before the last period. Carries `data-series` with the series key, and `data-dashed` on a dashed series.',
      slot: 'cl-chart-line',
      props: { line: { type: 'ChartLineItem', doc: 'An entry from the `LineChart.Lines` children function.' } },
    },
    'LineChart.YAxis': {
      description: 'Value labels beside the plot, left out while the chart has no rows. The axis contains zero.',
      slot: 'cl-chart-y-axis',
      props: {
        format: {
          type: '(value: number) => React.ReactNode',
          doc: 'Formats a tick value.',
          default: "the chart's `formatValue(value, 'axis')`",
        },
        children: {
          type: '(ticks: readonly ChartYTickItem[]) => React.ReactNode',
          doc: 'Replaces the labels, usually with one `LineChart.YTick` per entry.',
        },
      },
    },
    'LineChart.YTick': {
      description: 'One value label, in the secondary color with tabular figures.',
      slot: 'cl-chart-y-tick',
      props: { tick: { type: 'ChartYTickItem', doc: 'An entry from the `LineChart.YAxis` children function.' } },
    },
    'LineChart.XAxis': {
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
          doc: 'Replaces the labels, usually with one `LineChart.XTick` per entry.',
        },
      },
    },
    'LineChart.XTick': {
      description: 'One category label. Takes the foreground color under `data-active`.',
      slot: 'cl-chart-x-tick',
      props: { tick: { type: 'XTick', doc: 'An entry from the `LineChart.XAxis` children function.' } },
    },
    'LineChart.Tooltip': {
      description:
        "Pointer and keyboard selection (`cl-chart-selection`), with a focus ring and a pointer cursor when the chart has `onActivate`, a rule at the selected period behind the lines (`cl-chart-cursor`), and the tooltip surface, fading in and out. The body is what the chart's `tooltip` prop renders.",
      slot: 'cl-chart-tooltip',
      props: {
        cursor: { type: 'boolean', doc: 'Draws the rule at the selected period.', default: 'true' },
        side: { type: "'left' | 'right'", doc: 'The side tried first.', default: "'right'" },
        sideOffset: { type: 'number', doc: 'Gap in px between the selected period and the tooltip.', default: '12' },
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
    'LineChart.TooltipContent': {
      description:
        'The body of a chart tooltip (`cl-chart-tooltip-content`): a heading, metrics, one row per series with a value, and a footer that wraps to their width.',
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
      title: 'A line chart',
      code: `
const series: ChartSeries<Row>[] = [
  { key: 'users', label: 'Active users', color: 1, value: row => row.users },
];

<LineChart.Root aria-label='Active users by day' data={rows} index={getDay} series={series} />
`,
    },
    {
      title: 'A dashed goal beside measured values',
      code: `
const series: LineChartSeries<Row>[] = [
  { key: 'retention', label: 'Retention', color: 1, value: row => row.retention },
  { key: 'goal', label: 'Goal', color: 'var(--cl-color-foreground-secondary)', dashed: true, value: () => 40 },
];

<LineChart.Root aria-label='Weekly retention' data={rows} index={getWeek} series={series} />
`,
    },
    {
      title: 'A sparkline',
      code: `
<LineChart.Root aria-label='Calls over the last 30 days' data={rows} index={getDay} series={series} height={24}>
  <LineChart.Plot>
    <LineChart.Lines>{lines => lines.map(line => <LineChart.Line key={line.key} line={line} />)}</LineChart.Lines>
  </LineChart.Plot>
</LineChart.Root>
`,
    },
    {
      title: 'A figure that follows the hovered day',
      code: `
const [day, setDay] = useState<string | null>(null);

<LineChart.Root
  aria-label='Active users by day'
  data={rows}
  index={getDay}
  series={series}
  onSelectionChange={selection => setDay(selection?.category ?? null)}
>
  <Figure value={usersOn(day ?? today)} />
  <LineChart.Plot />
</LineChart.Root>
`,
    },
  ],
  related: ['BarChart', 'Tooltip', 'EmptyState'],
} satisfies ComponentDoc<{
  'LineChart.Root': LineChartRootProps<unknown>;
  'LineChart.Plot': ChartPlotProps;
  'LineChart.Legend': ChartLegendProps;
  'LineChart.Grid': ChartGridProps;
  'LineChart.YLine': ChartYLineProps;
  'LineChart.Lines': ChartLinesProps;
  'LineChart.Line': ChartLineProps;
  'LineChart.YAxis': ChartYAxisProps;
  'LineChart.YTick': ChartYTickProps;
  'LineChart.XAxis': ChartXAxisProps;
  'LineChart.XTick': ChartXTickProps;
  'LineChart.Tooltip': ChartTooltipProps;
  'LineChart.TooltipContent': ChartTooltipContentProps;
}>;
