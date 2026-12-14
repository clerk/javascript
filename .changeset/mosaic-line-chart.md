---
'@clerk/mosaic': minor
---

Add a styled `LineChart` at `@clerk/mosaic/components/chart`. `LineChart.Root` takes the same rows, category key and series as `BarChart.Root`. With no children it draws the legend, a dotted grid, one line per series, both axes and a tooltip with one row per series.

```tsx
import { LineChart, type LineChartSeries } from '@clerk/mosaic/components/chart';

const series: LineChartSeries<Row>[] = [
  { key: 'retention', label: 'Retention', color: 1, value: row => row.retention },
  { key: 'goal', label: 'Goal', color: 'var(--cl-color-foreground-secondary)', dashed: true, value: row => row.goal },
];

<LineChart.Root
  aria-label='Weekly retention'
  data={rows}
  index={row => row.week}
  series={series}
/>;
```

A `null`, `undefined` or non-finite value leaves a gap, and `0` is drawn. A dot marks a value with no neighbour and the end of a line that stops before the last period. `dashed` dashes a line and its swatch. The first series paints on top.

Children set the layout, as on the bar chart. For a sparkline, render `LineChart.Lines` alone in `LineChart.Plot`, at any `height`. Its children replace the zero line and the lines, so mapping only the lines leaves the zero line out:

```tsx
<LineChart.Root aria-label='Calls over the last 30 days' data={rows} index={getDay} series={series} height={24}>
  <LineChart.Plot>
    <LineChart.Lines>{lines => lines.map(line => <LineChart.Line key={line.key} line={line} />)}</LineChart.Lines>
  </LineChart.Plot>
</LineChart.Root>
```

Its styles ship in `@clerk/mosaic/chart.css`, beside the bar chart's. The headless `Chart` primitive gains `Chart.useLineChart`, `Chart.Lines`, `Chart.Line` and `Chart.Dot`.
