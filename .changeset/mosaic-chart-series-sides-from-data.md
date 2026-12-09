---
'@clerk/mosaic': minor
---

**Breaking:** Remove `negative` from `ChartSeries`. Bars already drew above or below zero by the sign of each value, and the flag only ordered the legend and placed zero values in the tooltip. `BarChart` now reads both from `data`: a series with no positive value, including one whose values are all zero, lists after the stack above zero in the legend, and its zero values list with the tooltip's negative section. Return negative numbers from `value` for a series below zero. TypeScript flags a series literal that still sets the flag; delete it.

| Before                                         | After                          |
| ---------------------------------------------- | ------------------------------ |
| `{ key, label, color, value, negative: true }` | `{ key, label, color, value }` |

Find usages with `git grep -n "negative: true"`.
