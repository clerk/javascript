---
'@clerk/mosaic': minor
---

Add filtering to `Menu`. Put a `Menu.Input` in `Menu.Popup`, named with `aria-label` and with `clearLabel` naming its clear button, and wrap the items in `Menu.List` to filter them by their `label` as the user types, ignoring case, accents and punctuation. The input renders as a search row pinned above the items, with a clear button while it has text, and focus stays in it while the arrow keys move the highlight and `Enter` picks an item. `Menu.Empty` shows its children when nothing matches, radio groups with no matching items hide, and separators hide while there is a query. The query clears once the menu closes. Opening the menu by touch leaves focus on the trigger so the on-screen keyboard doesn't pop up.

`Menu.Root` takes `inputValue`, `defaultInputValue` and `onInputValueChange` to control the query, `filter` to change how items match (or `null` to filter them yourself), and `autoHighlight` to highlight the first match as the user types. A submenu's `Menu.Trigger` takes a `label` so the parent's filter can match it.

The headless `Menu` primitive gains the same `Input`, `List`, `Empty` and `Clear` parts.
