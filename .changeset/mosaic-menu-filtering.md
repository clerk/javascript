---
'@clerk/mosaic': minor
---

Add search filtering to `Menu`. Pass `items` to `Menu.Root` and render them with `Menu.Collection`, alongside the new `Menu.InputGroup`, `Menu.Input`, `Menu.Clear`, `Menu.List` and `Menu.Empty` parts.

`Menu`, `Combobox` and `PhoneInput` now rank matches the same way: exact labels first, then prefixes, then word starts, then anywhere, ignoring case and accents. Pass `filteredItems` to `Menu.Root` or `Combobox.Root` to supply your own matches.

Submenus now stay open once the pointer has moved into them, and close when another item in the parent menu is hovered.

Popups placed left or right of their trigger, such as `Menu`, `Popover`, `Select`, `Combobox`, `Autocomplete` and `Tooltip`, now grow to the available height instead of staying at the height they opened at.
