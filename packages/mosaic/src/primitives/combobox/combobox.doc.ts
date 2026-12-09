import type { ComponentDoc } from '../../docs-schema';
import type { ComboboxArrowProps } from './combobox-arrow';
import type { ComboboxChipProps } from './combobox-chip';
import type { ComboboxChipRemoveProps } from './combobox-chip-remove';
import type { ComboboxChipsProps } from './combobox-chips';
import type { ComboboxClearProps } from './combobox-clear';
import type { ComboboxCollectionProps } from './combobox-collection';
import type { ComboboxEmptyProps } from './combobox-empty';
import type { ComboboxInputProps } from './combobox-input';
import type { ComboboxInputGroupProps } from './combobox-input-group';
import type { ComboboxItemProps } from './combobox-item';
import type { ComboboxItemIndicatorProps } from './combobox-item-indicator';
import type { ComboboxListProps } from './combobox-list';
import type { ComboboxPopupProps } from './combobox-popup';
import type { ComboboxPortalProps } from './combobox-portal';
import type { ComboboxPositionerProps } from './combobox-positioner';
import type { ComboboxProps } from './combobox-root';
import type { ComboboxSelectAllProps } from './combobox-select-all';
import type { ComboboxSeparatorProps } from './combobox-separator';
import type { ComboboxTriggerProps } from './combobox-trigger';
import type { ComboboxValueProps } from './combobox-value';

export default {
  name: 'Combobox',
  description:
    'Headless, unstyled select input: typing searches the items and choosing one keeps its value. With `multiple`, choosing toggles values, shown as chips. Focus stays on the input while the arrow keys move a virtual highlight. Given `items`, it filters them by label and shows `Empty` when none match.',
  useFor: [
    'the base for a styled select with search',
    'picking one value from a long list by typing',
    'picking several values from a list, shown as removable chips',
    'a search field inside a popover that picks one value',
  ],
  keywords: [
    'combobox',
    'multi-select',
    'chips',
    'select',
    'searchable select',
    'typeahead',
    'listbox',
    'picker',
    'filter',
  ],
  practices: [
    {
      do: false,
      text: 'Use the primitive where the styled `Combobox` fits. Use `Combobox` instead.',
    },
    {
      do: true,
      text: 'Pass `items` and `itemToStringLabel` on the root, render items through `Combobox.Collection`, and annotate its `children` parameter with the item type.',
    },
    { do: true, text: 'Keep `Combobox.Empty` mounted, so screen readers announce the message when it appears.' },
    {
      do: true,
      text: 'Pass a localized `aria-label` to `Combobox.Trigger`, and to `Combobox.Clear`, which defaults to an English `Clear`.',
    },
    {
      do: true,
      text: 'Pass a localized `aria-label` to `Combobox.ChipRemove`, such as `Remove Apple`, and to `Combobox.Chips`.',
    },
    {
      do: true,
      text: 'Pass `defaultInputValue` when an initial selection has a label that differs from its value.',
    },
    {
      do: true,
      text: 'For search inside another popup, pass `inline`, render `Combobox.List`, and bind `open` to the outer popup.',
    },
    { do: false, text: 'Pass `id` to an item or the list. The primitive owns them to wire the ARIA pairing.' },
  ],
  parts: {
    'Combobox.Root': {
      description:
        'Holds the search text, the selected value and the open state. Renders no element. Closing restores the selected label in the input; clearing the input clears the selection.',
      props: {
        items: {
          type: 'readonly Item[]',
          doc: 'Every item. `Collection` renders the ones whose label contains the search text.',
        },
        itemToStringLabel: {
          type: '(item: Item) => string',
          doc: 'The label `items` are searched by. Required with `items`.',
        },
        multiple: {
          type: 'boolean',
          doc: 'Selects several values. Choosing an item toggles it; the popup stays open while the search is empty, and picking after typing clears the search and closes it. Values become `string[]`.',
        },
        maxSelected: {
          type: 'number',
          doc: 'With `multiple`, how many values can be selected. Once reached, the unselected items are disabled. A value above it is kept.',
        },
        value: {
          type: 'string | string[] | null',
          doc: 'The selected value, or `null` for none, when controlled. An array with `multiple`.',
        },
        defaultValue: {
          type: 'string | string[] | null',
          doc: 'The selected value on mount, when uncontrolled. An array with `multiple`.',
          default: 'null',
        },
        onValueChange: {
          type: '(value: string | string[] | null) => void',
          doc: 'Called with the selected value, or `null` when cleared. Called with an array with `multiple`.',
        },
        inputValue: { type: 'string', doc: 'The search text, when controlled.' },
        defaultInputValue: { type: 'string', doc: 'The search text on mount, when uncontrolled.', default: "''" },
        onInputValueChange: { type: '(value: string) => void', doc: 'Called with the new search text.' },
        open: { type: 'boolean', doc: 'Whether the popup is open, when controlled.' },
        defaultOpen: {
          type: 'boolean',
          doc: 'Whether the popup is open on mount, when uncontrolled.',
          default: 'false',
        },
        onOpenChange: { type: '(open: boolean) => void', doc: 'Called with the new open state.' },
        placement: { type: 'Placement', doc: 'Floating UI placement of the positioner.', default: "'bottom-start'" },
        sideOffset: { type: 'number', doc: 'Gap in px between the anchor and the positioner.', default: '4' },
        inline: {
          type: 'boolean',
          doc: 'A search input inside another surface. Selecting clears the search instead of showing the label.',
        },
        openOnInputClick: {
          type: 'boolean',
          doc: 'Opens the popup when the input is clicked. No effect with `inline`.',
        },
        disabled: {
          type: 'boolean',
          doc: 'Disables the input, trigger and clear button, keeps the popup closed, and blocks removing chips. Sets `data-disabled` on the input and `Chips`.',
          default: 'false',
        },
      },
    },
    'Combobox.Input': {
      description:
        'An `input` with `aria-autocomplete="list"`. Typing opens the popup and highlights the first option; Enter selects the highlighted one. Carries `data-open` or `data-closed`.',
    },
    'Combobox.InputGroup': {
      description:
        'A `div` around the input and its buttons. The popup anchors to it, and a press inside it does not close the popup.',
    },
    'Combobox.Trigger': {
      description:
        'A `button`, out of the tab order, that toggles the popup and keeps focus on the input. Carries `aria-expanded`, `aria-haspopup="listbox"`, and `data-open` or `data-closed`.',
    },
    'Combobox.Clear': {
      description:
        'A `button`, out of the tab order, that clears the search and selection and focuses the input. Renders only while there is text or a selection.',
    },
    'Combobox.Value': {
      description: 'Renders no element. Calls its children with the selected values, to render a `Chip` per value.',
      props: {
        children: { type: '(value: string[]) => ReactNode', doc: 'Renders the selection.' },
      },
    },
    'Combobox.Chips': {
      description:
        'A `div` around the chips and the input, used with `multiple`. Has `role="toolbar"` while it holds chips. A press on its empty space focuses the input, and does not close the popup.',
    },
    'Combobox.Chip': {
      description:
        'A `div` for one selected value, out of the tab order. Arrow keys move between chips and the input; Backspace or Delete removes it, and Escape returns focus to the input. Focusing it closes the popup.',
      props: {
        value: { type: 'string', doc: 'The selected value this chip shows.' },
      },
    },
    'Combobox.ChipRemove': {
      description:
        'A `button`, out of the tab order, that removes its chip and focuses the input. Has no default label.',
    },
    'Combobox.Portal': {
      description: 'Portals its children while the popup is mounted.',
      props: {
        root: { type: 'HTMLElement | null | React.RefObject<HTMLElement | null>', doc: 'The element to portal into.' },
      },
    },
    'Combobox.Positioner': {
      description:
        'The floating `div`, matched to the anchor width and capped at the available height. Carries `data-side`. Closes on Escape or an outside press.',
      props: {
        anchor: {
          type: 'HTMLElement | null',
          doc: 'The element to position against.',
          default: 'the `InputGroup`, then the input',
        },
      },
    },
    'Combobox.Popup': {
      description:
        'Wraps the items with transition attributes. Its children stay frozen while it closes, so the list does not change mid-exit.',
    },
    'Combobox.List': {
      description:
        'An inline listbox, used in place of `Positioner` and `Popup` inside another surface. Escape and outside presses pass to that surface.',
    },
    'Combobox.Collection': {
      description:
        'Renders the root `items` that match the search. Renders all of them when the input shows the selected label.',
      props: {
        children: {
          type: '(item: Item) => ReactNode',
          doc: 'Renders one item. Annotate the parameter with the item type.',
        },
      },
    },
    'Combobox.Item': {
      description:
        'One `role="option"`. Carries `data-selected`, `data-active` while highlighted, and `data-disabled`. A click selects it and returns focus to the input.',
      props: {
        value: { type: 'string', doc: 'The value passed to `onValueChange`.' },
        label: { type: 'string', doc: 'The text shown in the input once selected.', default: '`value`' },
        disabled: {
          type: 'boolean',
          doc: 'Keeps the item reachable with the arrow keys, but Enter and clicks do not select it.',
        },
      },
    },
    'Combobox.SelectAll': {
      description:
        'A `div` with `role="option"` that selects every enabled item that matches the search, or clears them once all are selected. Disabled items keep their state, and the search and popup stay as they are. `aria-checked` is `mixed` while only some are selected. Disabled when nothing it covers can be chosen, or when choosing them all would pass `maxSelected`. Renders nothing unless the root is `multiple`. First in arrow-key order; Enter in the input toggles it while it is highlighted, and a click toggles it and returns focus to the input. Carries `data-checked`, `data-indeterminate`, `data-active` and `data-disabled`.',
      props: {
        label: { type: 'string', doc: 'Matched by typeahead.' },
      },
    },
    'Combobox.Separator': {
      description: 'A `div` with `role="presentation"` between items. Arrow keys skip it.',
    },
    'Combobox.ItemIndicator': {
      description:
        'An `aria-hidden` `span` that renders only inside the selected item, such as a check mark. Carries `data-selected`.',
      props: {
        keepMounted: {
          type: 'boolean',
          doc: 'Keeps it rendered in unselected items too, with `data-selected` only on the selected one.',
          default: 'false',
        },
      },
    },
    'Combobox.Empty': {
      description:
        'A polite `role="status"` region that shows its children only when no `items` match. Without `items` on the root it always shows them.',
    },
    'Combobox.Arrow': {
      description: 'An optional `svg` arrow pointing at the anchor, from Floating UI. Carries `data-side`.',
    },
  },
  examples: [
    {
      title: 'Search a list',
      code: `
<Combobox.Root items={fruits} itemToStringLabel={fruit => fruit}>
  <Combobox.InputGroup>
    <Combobox.Input aria-label='Fruit' />
    <Combobox.Trigger aria-label='Show fruits' />
  </Combobox.InputGroup>
  <Combobox.Positioner>
    <Combobox.Popup>
      <Combobox.Empty>No fruit found</Combobox.Empty>
      <Combobox.Collection>
        {(fruit: string) => (
          <Combobox.Item key={fruit} value={fruit}>
            {fruit}
            <Combobox.ItemIndicator>✓</Combobox.ItemIndicator>
          </Combobox.Item>
        )}
      </Combobox.Collection>
    </Combobox.Popup>
  </Combobox.Positioner>
</Combobox.Root>
`,
    },
    {
      title: 'Pick several',
      code: `
<Combobox.Root multiple items={fruits} itemToStringLabel={fruit => fruit}>
  <Combobox.Chips aria-label='Selected fruits'>
    <Combobox.Value>
      {(values: string[]) =>
        values.map(fruit => (
          <Combobox.Chip key={fruit} value={fruit}>
            {fruit}
            <Combobox.ChipRemove aria-label={\`Remove \${fruit}\`}>×</Combobox.ChipRemove>
          </Combobox.Chip>
        ))
      }
    </Combobox.Value>
    <Combobox.Input aria-label='Fruits' />
  </Combobox.Chips>
  <Combobox.Positioner>
    <Combobox.Popup>
      <Combobox.Collection>
        {(fruit: string) => (
          <Combobox.Item key={fruit} value={fruit}>
            {fruit}
          </Combobox.Item>
        )}
      </Combobox.Collection>
    </Combobox.Popup>
  </Combobox.Positioner>
</Combobox.Root>
`,
    },
  ],
  related: ['Autocomplete', 'Select'],
} satisfies ComponentDoc<{
  'Combobox.Root': ComboboxProps;
  'Combobox.Input': ComboboxInputProps;
  'Combobox.InputGroup': ComboboxInputGroupProps;
  'Combobox.Trigger': ComboboxTriggerProps;
  'Combobox.Value': ComboboxValueProps;
  'Combobox.Chips': ComboboxChipsProps;
  'Combobox.Chip': ComboboxChipProps;
  'Combobox.ChipRemove': ComboboxChipRemoveProps;
  'Combobox.Clear': ComboboxClearProps;
  'Combobox.Portal': ComboboxPortalProps;
  'Combobox.Positioner': ComboboxPositionerProps;
  'Combobox.Popup': ComboboxPopupProps;
  'Combobox.List': ComboboxListProps;
  'Combobox.Collection': ComboboxCollectionProps<unknown>;
  'Combobox.Item': ComboboxItemProps;
  'Combobox.SelectAll': ComboboxSelectAllProps;
  'Combobox.Separator': ComboboxSeparatorProps;
  'Combobox.ItemIndicator': ComboboxItemIndicatorProps;
  'Combobox.Empty': ComboboxEmptyProps;
  'Combobox.Arrow': ComboboxArrowProps;
}>;
