---
'@clerk/mosaic': minor
---

**Breaking:** `IconFrame` now uses the theme foreground color by default. Monochrome logos stay the same color when a parent row changes color on hover.

| Before | After |
| --- | --- |
| `<IconFrame>` inherited its parent's text color | Use `<IconFrame>` for the theme foreground or set `color: inherit` on `.cl-icon-frame` to keep the previous behavior |

Find affected frames with `git grep -n '<IconFrame'`.
