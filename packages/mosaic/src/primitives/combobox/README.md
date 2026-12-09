# Combobox

A headless single-selection input. Typing searches options; choosing one remembers its value.

```tsx
import { Combobox } from '../../primitives/combobox';

<Combobox.Root
  items={['Apple', 'Banana']}
  itemToStringLabel={item => item}
>
  <Combobox.Input aria-label='Fruit' />
  <Combobox.Trigger aria-label='Show fruits' />
  <Combobox.Positioner>
    <Combobox.Popup>
      <Combobox.Empty>No fruit found</Combobox.Empty>
      <Combobox.Collection>
        {(item: string) => (
          <Combobox.Item
            key={item}
            value={item}
          >
            {item}
            <Combobox.ItemIndicator>✓</Combobox.ItemIndicator>
          </Combobox.Item>
        )}
      </Combobox.Collection>
    </Combobox.Popup>
  </Combobox.Positioner>
</Combobox.Root>;
```

`value`, `defaultValue`, and `onValueChange` control the selected option. Clearing the input clears selection with `null`. `inputValue`, `defaultInputValue`, and `onInputValueChange` control search text separately.

`items` and `itemToStringLabel` on `Root` give the options to search. `Collection` renders the ones whose label contains the search text, case-insensitively. Annotate its `children` parameter with the item type. `Empty` is a polite `role="status"` region that shows its children only when nothing matches. Keep it mounted, so screen readers announce the message when it appears. Without `items`, it always shows its children.

Wrap the input and its controls in `Combobox.InputGroup` to position the popup against the whole group. Pressing anywhere inside the group keeps the popup open. The popup anchors to the Positioner's `anchor` if given, then the `Combobox.InputGroup`, then the input.

```tsx
<Combobox.InputGroup>
  <Combobox.Input aria-label='Fruit' />
  <Combobox.Trigger aria-label='Show fruits' />
</Combobox.InputGroup>
```

Dismissal restores the selected label. Reopening shows all options until typing starts. Hover and keyboard highlighting do not change selection.

With `multiple`, `Combobox.SelectAll` selects every enabled item that matches the search, or clears them once all are selected. Disabled items keep their state, and the search and popup stay as they are. It is disabled when nothing it covers can be chosen, or when choosing them all would pass `maxSelected`. It comes first in arrow-key order, Enter in the input toggles it while it is highlighted, and `aria-checked` is `mixed` while only some are selected. `Combobox.Separator` divides it from the items.

```tsx
<Combobox.Popup>
  <Combobox.SelectAll>Select all</Combobox.SelectAll>
  <Combobox.Separator />
  <Combobox.Collection>
    {(item: string) => (
      <Combobox.Item
        key={item}
        value={item}
      >
        {item}
      </Combobox.Item>
    )}
  </Combobox.Collection>
</Combobox.Popup>
```

For search inside another popup, use `inline` with `List` and bind `open` to the outer popup. Closing clears search without clearing selection. Supply `defaultInputValue` when an initial selection's label differs from its value.

Combobox owns its selection state and rendering parts independently of Autocomplete. Both use general headless utilities for rendering, controllable state, and transitions. Mosaic adds styling separately.
