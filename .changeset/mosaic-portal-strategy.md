---
'@clerk/mosaic': minor
---

Add a `strategy` prop to `PortalProvider`. Set `strategy="fixed"` so anchored overlays below it (Select, Popover, Menu, Tooltip, Combobox, Autocomplete and anchored toasts) position with `position: fixed` and are no longer clipped when the portal container sits inside an `overflow: hidden` ancestor. Modals that `Switcher` opens, such as invite members, keep the strategy too. The default stays `'absolute'`.
