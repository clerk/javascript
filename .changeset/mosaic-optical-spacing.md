---
'@clerk/mosaic': patch
---

`Button`, `Badge` and `Banner` now derive their inline padding and icon gap from the font's line and cap height, so icons sit as far from the side as from the top and labels stay balanced when a theme changes the font, type scale, spacing or radius. `Badge` icons should use `<Icon size='inherit'>`.
