---
'@clerk/mosaic': minor
---

Add a styled `Chart` at `@clerk/mosaic/components/chart`. `BarChart.Root` takes rows, a category key and series that each name a color. With no children it draws the legend, a dotted grid, the bars, both axes and a tooltip with one row per series. It handles values above and below zero, a projected total, dimming through `highlight`, an empty state and a retry when the Canvas fails to paint.

```tsx
import { BarChart, type ChartSeries } from '@clerk/mosaic/components/chart';

const series: ChartSeries<Row>[] = [
  { key: 'signups', label: 'Sign-ups', color: 1, value: row => row.signups },
  { key: 'churned', label: 'Churned', color: 3, value: row => row.churned, negative: true },
];

<BarChart.Root
  aria-label='Weekly growth'
  data={rows}
  index={row => row.week}
  series={series}
/>;
```

Each series names its color: a palette slot from `1` to `6` or a CSS color. `negative: true` marks a series drawn below zero. The legend lists the series top to bottom as the bars draw, and the tooltip lists a zero value with the section its series is drawn in. The `tooltip` prop renders a custom tooltip body, typed from `data`.

Children set the layout. `BarChart.Legend` goes anywhere, such as in a row beside an action, and `BarChart.Plot` holds the layers drawn on the plot. Each axis reserves its own room beside the plot, so leaving one out needs no `margin`. Leaving out `BarChart.Tooltip` gives a chart that takes no focus.

```tsx
<BarChart.Root aria-label='Weekly growth' data={rows} index={getWeek} series={series} onActivate={openPeriod}>
  <header>
    <BarChart.Legend />
    <ExportButton />
  </header>
  <BarChart.Plot>
    <BarChart.Grid />
    <BarChart.Bars />
    <BarChart.XAxis ticks='calendar' />
    <BarChart.Tooltip />
  </BarChart.Plot>
</BarChart.Root>
```

The chart's styles ship in their own sheet, `@clerk/mosaic/chart.css`, so `styles.css` does not grow for apps that render no chart. Import it into the same cascade layer as `styles.css`:

```css
@import '@clerk/mosaic/styles.css' layer(components);
@import '@clerk/mosaic/chart.css' layer(components);
```

The palette ships in `chart.css` as six new tokens, `--cl-color-chart-1` to `--cl-color-chart-6`, a gray ramp that mixes `--cl-color-neutral` into `--cl-color-surface`, so it follows the theme in light and dark mode. Set the tokens to give series hues.
