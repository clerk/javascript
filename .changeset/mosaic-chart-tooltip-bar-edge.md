---
'@clerk/mosaic': minor
---

**Breaking:** `Chart.Tooltip` and `BarChart.Tooltip` keep `sideOffset` from the side of the selected bar as painted, at any bar width, instead of from the period's center. The default gap is now 4px, so the styled tooltip no longer touches a 32px bar or covers a wider one. `tooltipAnchor` on the chart object is the span the tooltip sits beside: the selected bar's left and right sides as painted, or the whole band when no `Chart.Bar` is mounted.

| Before                                          | After                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| `sideOffset` measured from the category center  | `sideOffset` measured from the side of the painted bar                 |
| `sideOffset` default `16`                       | `sideOffset` default `4`                                               |
| `chart.tooltipAnchor`: `{ x, y }`, the center   | `chart.tooltipAnchor`: `{ left, right, y }` (`ChartTooltipAnchor`)     |

To keep a tooltip where it was, pass the old offset minus half the bar width. A custom popover that read `tooltipAnchor.x` reads `left` or `right` for the side it opens on; TypeScript flags the old field.

Find usages with `git grep -nE "tooltipAnchor|sideOffset"` in files that import `@clerk/mosaic/primitives/chart` or `@clerk/mosaic/components/chart`.
