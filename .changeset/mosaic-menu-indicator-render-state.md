---
'@clerk/mosaic': minor
---

A `Checkbox` placed inside `Menu.CheckboxItemIndicator` now follows its menu item: it takes the item's checked and disabled state and a matching size, and never takes focus or a click, so the row stays the only control.

```tsx
<Menu.CheckboxItemIndicator>
  <Checkbox />
</Menu.CheckboxItemIndicator>
```

A `Radio.Item` placed inside `Menu.RadioItemIndicator` follows its item the same way.

```tsx
<Menu.RadioItemIndicator>
  <Radio.Item />
</Menu.RadioItemIndicator>
```

Content passed as `children` to `Menu.CheckboxItemIndicator` or `Menu.RadioItemIndicator` now stays visible while the item is unchecked; only the default check hides. A `render` function on either indicator now receives the item's `checked` and `disabled` state as its second argument.

`Checkbox` now keeps its tick color when placed inside a component that tints icons, such as a menu item or a button.
