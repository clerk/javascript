---
'@clerk/mosaic': patch
---

`Drawer` now keeps a focused field above the on-screen keyboard the same way `Dialog` does, including when the sheet rests at a lower snap point: the sheet opens fully while the keyboard is up and returns to its snap point when it closes. On iOS, open overlays that lock scrolling (`Dialog`, `Drawer`, `Select`) now stop a touch drag from panning the page behind them, while still letting you drag a text selection's handles.
