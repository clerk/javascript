---
'@clerk/mosaic': patch
---

`<Switcher />` keeps its `.cl-switcher-*` classes when Organizations is disabled. It used to switch to `.cl-user-button-*` along with the user-only menu, so CSS written for `.cl-switcher-*` stopped matching.
