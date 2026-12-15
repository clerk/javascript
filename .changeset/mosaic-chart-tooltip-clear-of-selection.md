---
'@clerk/mosaic': minor
---

**Breaking:** Keep the chart tooltip off the selected bar or point on a narrow chart. Below a 416px plot it used to pin to the top left of the chart, over whatever was selected there. It now sits beside the selection wherever either side has room, and otherwise above the plot, or below it without room above. `data-side` can now be `top`.

`pinned` loses its `'auto'` value, which was the default. TypeScript flags it.

| Before          | After                                                 |
| --------------- | ----------------------------------------------------- |
| `pinned='auto'` | Remove the prop                                       |
| `pinned`        | No change. Pins to the top left at any width          |
| `pinned={false}` | Now the default. A tooltip that fits on neither side goes above the plot instead of over the selection |

Find usages with `git grep -n "pinned='auto'"`.
