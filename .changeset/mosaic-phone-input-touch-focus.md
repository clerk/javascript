---
'@clerk/mosaic': patch
---

Opening `PhoneInput`'s country picker by touch or pen no longer focuses the country search, so the on-screen keyboard stays closed until the user taps the search. `Popover` with `initialFocus='first'` now focuses the popup itself after a touch or pen press. Mouse, keyboard and screen-reader opens still focus the first field.
