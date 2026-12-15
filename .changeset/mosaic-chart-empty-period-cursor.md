---
'@clerk/mosaic': patch
---

Keep the chart cursor on a period without values. Hovering it or reaching it with the keyboard now shows the cursor and highlights its X label, with no tooltip. Screen readers hear its name, such as `Feb, No values for this period`. Before, the cursor disappeared and the announcement named no period. `onSelectionChange` still reports null there. The headless chart object gains `currentCategory`.
