---
'@clerk/mosaic': minor
---

Add search filtering to `Menu`. Pass `items` to `Menu.Root` and render them with `Menu.Collection`, alongside the new `Menu.InputGroup`, `Menu.Input`, `Menu.Clear`, `Menu.List` and `Menu.Empty` parts.

`Menu`, `Combobox` and `PhoneInput` now rank matches the same way: exact labels first, then prefixes, then word starts, then anywhere, ignoring case and accents. Pass `filteredItems` to `Menu.Root` or `Combobox.Root` to supply your own matches.

Submenus now stay open once the pointer has moved into them, and close when another item in the parent menu is hovered.

A `Menu`, `Popover`, `Select` or `Combobox` placed to the left or right of its trigger can now grow to the height available on screen, instead of staying capped at the height it first opened at.
