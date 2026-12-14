---
'@clerk/mosaic': patch
---

Show where the keyboard is on a chart period without values. The cursor and the highlighted X label stay on it, and screen readers hear its name, such as `Feb, No values for this period`. Before, both disappeared and the announcement named no period. The headless chart object gains `currentCategory`.
