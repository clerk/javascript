---
'@clerk/mosaic': patch
---

The `profile` dialog no longer fills the window on desktop. From 48rem wide it is capped at 50rem (800px) tall and 64rem wide, and shrinks to fit smaller windows. Below 48rem it still takes the full screen.

In the card and in the `profile` dialog, `Profile.Nav` now scrolls when its pages are taller than the surface, so every page stays reachable. With `elevation="flush"` it still grows with the page.
