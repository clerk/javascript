import type { ComponentDoc } from '../../docs-schema';
import type { ChartBrushProps, ChartOverviewProps } from './chart-zoom';

export default {
  name: 'Chart',
  description:
    'Horizontal zoom for line and bar charts. Pass the same zoom to charts that share ordered category keys. The chart keeps its Y scale and original row indexes.',
  useFor: [
    'zooming into a time period',
    'linking the visible range of several charts',
    'controlling a chart from a date picker',
  ],
  parts: {
    'Chart.Brush': {
      description:
        'Draws the selected interval while dragging in either direction. The default plot includes it. Place it beside the marks in a custom plot.',
      slot: 'cl-chart-brush',
    },
    'Chart.Overview': {
      description:
        'Keeps the full series visible before and after zooming. Place it inside the root beside the plot. Move the window with a pointer or the arrow keys.',
      slot: 'cl-chart-overview',
      props: { 'aria-label': { type: 'string', doc: 'Names the slider.', default: 'Move visible range' } },
    },
  },
  exports: {
    'Chart.useZoom': {
      description:
        'Call `Chart.useZoom()` for local state, or pass `{ range, onRangeChange }` to control it. Pass the object from `onRangeChange` back directly so the hook can recognize accepted changes with identical endpoints. Use `defaultRange` for an initial range. Each endpoint is an inclusive category key. Call `setRange({ start, end })` to zoom. Pass `{ replace: true }` as the second argument to update the range without adding a history entry. Use `canGoBack` to enable `back()` and `reset()` to clear the range.',
    },
  },
  practices: [
    {
      do: true,
      text: 'Pair zoom with a reset control that calls `zoom.reset()`. The overview pans within the series and Back only visits earlier ranges.',
    },
    {
      do: true,
      text: 'Provide a way to choose a range without dragging, such as a pair of date fields that call `zoom.setRange`.',
    },
  ],
  examples: [
    {
      title: 'Control a chart from outside its root',
      code: `
const zoom = Chart.useZoom();

return (
  <>
    <Button disabled={zoom.range === null} onClick={zoom.reset}>Reset</Button>
    <LineChart.Root data={data} index={index} series={series} zoom={zoom} aria-label="Daily users">
      <LineChart.Plot />
      <Chart.Overview />
    </LineChart.Root>
  </>
);
`,
    },
  ],
  related: ['BarChart', 'LineChart'],
} satisfies ComponentDoc<{
  'Chart.Brush': ChartBrushProps;
  'Chart.Overview': ChartOverviewProps;
}>;
