---
'@clerk/mosaic': minor
---

Add `maxSelected` to `Select` with `multiple`. Once that many values are selected, the unselected items are disabled until one is removed, and `Select.SelectAll` is disabled while selecting every item would pass the limit. A value above the limit is kept.

Disabled `Select` items can now be reached with the arrow keys, as with Base UI, but still can't be selected. Typing to jump to an item skips disabled items.
