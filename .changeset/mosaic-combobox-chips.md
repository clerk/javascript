---
'@clerk/mosaic': minor
---

**Breaking:** The headless `TagInput` primitive shares its chip keyboard and roles with `Combobox`. Its list and tags have new roles, and `TagInput.TagRemove` no longer names itself.

| Before                                                         | After                                                                            |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `TagInput.List` is `role="list"`                               | `TagInput.List` is `role="toolbar"` while it holds tags, with no role when empty |
| `TagInput.Tag` is `role="listitem"`                            | `TagInput.Tag` has no role                                                       |
| `TagInput.TagRemove` defaults `aria-label` to `Remove {value}` | Pass `aria-label`, such as ``aria-label={`Remove ${tag.value}`}``                |
| `Backspace` in the input moves focus to the last tag           | `Backspace` in an empty input removes the last tag                               |

Removing a focused tag with `Backspace` or `Delete` moves focus to the tag now in its place, then the previous tag, then the input. `Escape` on a focused tag returns focus to the input. The styled `TagInput` already passes a remove label, and takes a new `tagsLabel` prop to name its tag group. Find usages with `git grep -n "TagInput.TagRemove\|TagInput.List\|role=\"listitem\""`.

Tags no longer animate in and out. A removed tag leaves `useTagInput().tags` at once, and its entries drop the `present` field; render every entry it returns. The styled `TagInput` drops its sliding layout animation and uses tighter padding and gaps, matching `Combobox` chips.

`Combobox` supports `multiple`. Render the selection as `Combobox.Chip`s inside `Combobox.Chips`; picking an item toggles it and keeps the list open while the search is empty; picking after typing clears the search and closes the list. Each chip has a remove button named after its label, such as `Remove Apple`, and `removeLabel` translates "Remove". Inside a `Field`, `Combobox.Chips` is named by the field's label; outside one, give it an `aria-label`. `Escape` on a focused chip returns focus to the input. Compose a chip with `Combobox.ChipMedia`, for an icon or avatar, and `Combobox.ChipLabel`. Pass `maxSelected` to cap the selection; once it is reached, the unselected items are disabled.

Add `Combobox.SelectAll`, a row for `multiple` that selects every enabled item matching the search, or clears them once all are selected. It shows a check when all are selected and a dash when some are, keeps disabled items as they are, and is disabled when selecting them all would pass `maxSelected`. Place a `Combobox.Separator` between it and the items.

`Combobox.Root` takes `disabled`, which disables the input, trigger and clear button, keeps the popup closed, and blocks removing chips. The styled `Combobox` also reads it from a `Field` placed around it.

Disabled `Combobox` items stay reachable with the arrow keys, so screen readers announce them, but Enter and clicks still do not select them.
