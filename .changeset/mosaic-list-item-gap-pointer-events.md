---
'@clerk/mosaic': patch
---

Fix hovering the gap between Select, Menu and Combobox items when the host app sets `pointer-events: none` on `::before` and `::after`. The pointer now moves straight to the next item instead of dropping the highlight.
