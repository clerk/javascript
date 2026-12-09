import type { ComponentDoc } from '../../docs-schema';
import type { ComboboxCollectionProps } from '../../primitives/combobox/combobox-collection';
import type { ComboboxValueProps } from '../../primitives/combobox/combobox-value';
import type {
  ComboboxChipLabelProps,
  ComboboxChipMediaProps,
  ComboboxChipProps,
  ComboboxChipsProps,
  ComboboxClearProps,
  ComboboxDetailProps,
  ComboboxEmptyProps,
  ComboboxInputGroupProps,
  ComboboxInputProps,
  ComboboxItemIndicatorProps,
  ComboboxItemProps,
  ComboboxLabelProps,
  ComboboxListProps,
  ComboboxMediaProps,
  ComboboxPopupProps,
  ComboboxRootProps,
  ComboboxSelectAllProps,
  ComboboxSeparatorProps,
  ComboboxTriggerProps,
} from './combobox';

export default {
  name: 'Combobox',
  description:
    'A styled select input that searches its options as the user types, for one value or, with `multiple`, several shown as chips. Wraps the headless `Combobox` primitive; the popup portals and positions itself.',
  useFor: [
    'picking one option from a long list by typing to search',
    'a country or language picker',
    'picking several values, shown as removable chips, with `multiple`',
    'a search list inside another popup, with `inline` and `Combobox.List`',
  ],
  keywords: ['combobox', 'select', 'autocomplete', 'typeahead', 'search', 'picker', 'dropdown', 'listbox'],
  practices: [
    {
      do: true,
      text: 'Pass `items` and `itemToStringLabel` to `Combobox.Root` and render items with `Combobox.Collection`, so the search filters them.',
    },
    { do: true, text: 'Keep `Combobox.Empty` mounted, so screen readers announce it when nothing matches.' },
    {
      do: true,
      text: 'Wrap the input and its buttons in `Combobox.InputGroup`, so the popup lines up with the whole group.',
    },
    { do: true, text: "Pass `defaultInputValue` when an initial selection's label differs from its value." },
    {
      do: true,
      text: 'With `multiple`, `Combobox.Chips` takes its name from a `Field.Label` around it; outside a `Field`, give it an `aria-label`. Pass a localized `removeLabel` to each `Combobox.Chip`.',
    },
    {
      do: true,
      text: 'Give `Combobox.Input` and `Combobox.Trigger` a localized accessible name, and `Combobox.Clear` a localized `aria-label`.',
    },
  ],
  parts: {
    'Combobox.Root': {
      description:
        'Holds the open state, the search text and the selected value. Clearing the input selects `null`, unless `multiple` is set. Renders no element.',
      props: {
        items: {
          type: 'readonly Item[]',
          doc: 'Every item. `Collection` renders those that match the search.',
        },
        itemToStringLabel: { type: '(item: Item) => string', doc: 'The label an item is searched by.' },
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
          doc: 'The selected value, when controlled. An array with `multiple`.',
        },
        defaultValue: {
          type: 'string | string[] | null',
          doc: 'The selected value on mount. An array with `multiple`.',
          default: 'null',
        },
        onValueChange: {
          type: '(value: string | string[] | null) => void',
          doc: 'Called with the new value, or `null` when cleared. Called with an array with `multiple`.',
        },
        inputValue: { type: 'string', doc: 'The search text, when controlled.' },
        defaultInputValue: { type: 'string', doc: 'The search text on mount.', default: "''" },
        onInputValueChange: { type: '(value: string) => void', doc: 'Called with the new search text.' },
        open: { type: 'boolean', doc: 'Whether the popup is open, when controlled.' },
        defaultOpen: { type: 'boolean', doc: 'Whether the popup is open on mount.', default: 'false' },
        onOpenChange: { type: '(open: boolean) => void', doc: 'Called when the popup opens or closes.' },
        placement: {
          type: "'top' | 'right' | 'bottom' | 'left' | 'top-start' | 'top-end' | 'right-start' | 'right-end' | 'bottom-start' | 'bottom-end' | 'left-start' | 'left-end'",
          doc: 'Popup placement.',
          default: "'bottom-start'",
        },
        sideOffset: { type: 'number', doc: 'Gap between the anchor and the popup, in px.', default: '8' },
        inline: {
          type: 'boolean',
          doc: 'Search inside another surface. Bind `open` to that surface and use `Combobox.List`.',
        },
        openOnInputClick: {
          type: 'boolean',
          doc: 'Opens the popup when the input is clicked. No effect with `inline`.',
          default: 'true',
        },
        disabled: {
          type: 'boolean',
          doc: 'Disables the input, trigger and clear button, keeps the popup closed, and blocks removing chips. Defaults to the disabled state of a `Field` around the root.',
        },
      },
    },
    'Combobox.Collection': {
      description: "Renders the root's `items` that match the search text, case-insensitively. Renders no element.",
      props: {
        children: {
          type: '(item: Item) => ReactNode',
          doc: 'Renders one item. Annotate the parameter with the item type.',
        },
      },
    },
    'Combobox.Value': {
      description:
        'Renders no element. Calls its children with the selected values, to render a `Combobox.Chip` per value.',
      props: {
        children: { type: '(value: string[]) => ReactNode', doc: 'Renders the selection.' },
      },
    },
    'Combobox.Chips': {
      description:
        'The input group for `multiple`: holds the chips, then the input, and wraps as chips are added. A `toolbar` while it holds chips, named by its `aria-label`, or by the `Field` label when it has none; the name is read only then.',
      slot: 'cl-combobox-chips',
    },
    'Combobox.Chip': {
      description:
        'One selected value with a remove button, out of the tab order. Arrow keys move between chips and the input; Backspace or Delete removes it. Shows its value, or its text children, as the label.',
      slot: 'cl-combobox-chip',
      props: {
        value: { type: 'string', doc: 'The selected value this chip shows.' },
        removeLabel: {
          type: 'string',
          doc: "The remove button's action word, read before the chip's label: `Remove Clerk`.",
          default: "'Remove'",
        },
      },
    },
    'Combobox.ChipMedia': {
      description: 'A small leading slot for an icon or `xs` avatar, as a `span`. Hidden from assistive tech.',
      slot: 'cl-combobox-chip-media',
    },
    'Combobox.ChipLabel': {
      description: "The chip's text, as a `span`. Truncates to one line and names the remove button.",
      slot: 'cl-combobox-chip-label',
    },
    'Combobox.InputGroup': {
      description:
        'An `InputGroup.Root` around the input and its buttons. The popup anchors to it, and pressing inside it keeps the popup open.',
    },
    'Combobox.Input': {
      description:
        'The search `input`, rendered as `Input`. Inside an input group it is `ghost` and takes the group size.',
      slot: 'cl-combobox-input',
      props: {
        size: {
          type: 'ComboboxSize',
          doc: '`sm`, `md` or `lg`. Ignored inside an input group.',
          default:
            "The `InputGroup` size inside a group, else from `InputContext`, which a relaxed `Card` sets to `'lg'`, else `'md'`",
        },
        variant: {
          type: 'InputVariant',
          doc: 'The `Input` variant.',
          default: 'From `InputContext`, else `ghost` in an input group, else `default`',
        },
      },
    },
    'Combobox.Trigger': {
      description: 'A `Button` that toggles the popup. Shows a chevron when given no children.',
      slot: 'cl-combobox-trigger',
    },
    'Combobox.Clear': {
      description:
        "A `Button` that clears the search and the selection. Out of the tab order, with the default `aria-label` 'Clear'. Shows an X when given no children.",
      slot: 'cl-combobox-clear',
    },
    'Combobox.Popup': {
      description:
        'The floating, scrollable listbox. Portals and positions itself; the positioner carries `cl-combobox-positioner` and the scroll box `cl-combobox-viewport`.',
      slot: 'cl-combobox-popup',
      props: {
        anchor: {
          type: "React.ComponentPropsWithoutRef<typeof HeadlessCombobox.Positioner>['anchor']",
          doc: 'Positions the popup against this instead of the input group or input.',
        },
        portalRoot: {
          type: "React.ComponentPropsWithoutRef<typeof HeadlessCombobox.Portal>['root']",
          doc: 'Where the popup portals.',
          default: '`document.body`',
        },
      },
    },
    'Combobox.List': {
      description: 'A scrollable listbox in flow, for a combobox embedded in another surface. Turns on inline mode.',
      slot: 'cl-combobox-list',
    },
    'Combobox.Item': {
      description: 'One item.',
      slot: 'cl-combobox-item',
      props: {
        value: { type: 'string', doc: 'The value selected when the item is chosen.' },
        label: { type: 'string', doc: 'The text typeahead matches.', default: '`value`' },
        disabled: { type: 'boolean', doc: 'Makes the item unselectable.' },
      },
    },
    'Combobox.Media': {
      description: 'A square leading column for an icon, flag or avatar, as a `span`.',
      slot: 'cl-combobox-item-media',
    },
    'Combobox.Label': {
      description: "The item's name, as a `span`. Truncates to one line.",
      slot: 'cl-combobox-item-label',
    },
    'Combobox.Detail': {
      description: 'Secondary trailing text, such as a code or count. Stays whole while the label truncates.',
      slot: 'cl-combobox-item-detail',
    },
    'Combobox.SelectAll': {
      description:
        "A `role='option'` row that selects every enabled item that matches the search, or clears them once all are selected. Shows a check when all are selected and a dash when some are. Disabled items keep their state, and the search and popup stay as they are. Disabled when nothing it covers can be chosen, or when choosing them all would pass `maxSelected`. Renders nothing unless the root is `multiple`. Carries `data-checked`, `data-indeterminate`, `data-active` and `data-disabled`.",
      slot: 'cl-combobox-select-all',
      props: {
        label: { type: 'string', doc: 'Shown in the row; drives typeahead.' },
      },
    },
    'Combobox.Separator': {
      description:
        'A full-bleed divider between items, such as below `Combobox.SelectAll`. Hidden from assistive tech.',
      slot: 'cl-combobox-separator',
    },
    'Combobox.ItemIndicator': {
      description:
        'The check. Every item keeps room for it and only the selected item shows it. A checkmark when given no children.',
      slot: 'cl-combobox-item-indicator',
      props: {
        keepMounted: {
          type: 'boolean',
          doc: 'Renders it in every item, hidden but holding its width, with `data-selected` and visible only on the selected one. `false` renders it only in the selected item.',
          default: 'true',
        },
      },
    },
    'Combobox.Empty': {
      description: 'A polite `role="status"` region that shows its children only when nothing matches.',
      slot: 'cl-combobox-empty',
    },
  },
  examples: [
    {
      title: 'Several values as chips',
      code: `
<Combobox.Root multiple items={orgs} itemToStringLabel={org => org.name}>
  <Combobox.Chips aria-label={m.selectedOrganizations}>
    <Combobox.Value>
      {(values: string[]) =>
        orgs
          .filter(org => values.includes(org.id))
          .map(org => (
            <Combobox.Chip key={org.id} value={org.id} removeLabel={m.remove}>
              <Combobox.ChipMedia>
                <Avatar.Root size='fit'>
                  <Avatar.Image src={org.imageUrl} alt='' />
                </Avatar.Root>
              </Combobox.ChipMedia>
              <Combobox.ChipLabel>{org.name}</Combobox.ChipLabel>
            </Combobox.Chip>
          ))
      }
    </Combobox.Value>
    <Combobox.Input aria-label={m.organizations} />
  </Combobox.Chips>
  <Combobox.Popup>
    <Combobox.SelectAll label={m.selectAllOrganizations} />
    <Combobox.Separator />
    <Combobox.Collection>
      {(org: Org) => (
        <Combobox.Item key={org.id} value={org.id} label={org.name}>
          <Combobox.Label>{org.name}</Combobox.Label>
          <Combobox.ItemIndicator />
        </Combobox.Item>
      )}
    </Combobox.Collection>
  </Combobox.Popup>
</Combobox.Root>
`,
    },
    {
      title: 'A searchable picker',
      code: `
<Combobox.Root items={countries} itemToStringLabel={country => country.name}>
  <Combobox.InputGroup>
    <Combobox.Input aria-label={m.country} />
    <Combobox.Trigger aria-label={m.showCountries} />
  </Combobox.InputGroup>
  <Combobox.Popup>
    <Combobox.Empty>{m.noResults}</Combobox.Empty>
    <Combobox.Collection>
      {(country: Country) => (
        <Combobox.Item key={country.code} value={country.code} label={country.name}>
          <Combobox.Label>{country.name}</Combobox.Label>
          <Combobox.ItemIndicator />
        </Combobox.Item>
      )}
    </Combobox.Collection>
  </Combobox.Popup>
</Combobox.Root>
`,
    },
  ],
  related: ['InputGroup', 'Input', 'Menu'],
} satisfies ComponentDoc<{
  'Combobox.Root': ComboboxRootProps;
  'Combobox.Collection': ComboboxCollectionProps<unknown>;
  'Combobox.Value': ComboboxValueProps;
  'Combobox.Chips': ComboboxChipsProps;
  'Combobox.Chip': ComboboxChipProps;
  'Combobox.ChipMedia': ComboboxChipMediaProps;
  'Combobox.ChipLabel': ComboboxChipLabelProps;
  'Combobox.InputGroup': ComboboxInputGroupProps;
  'Combobox.Input': ComboboxInputProps;
  'Combobox.Trigger': ComboboxTriggerProps;
  'Combobox.Clear': ComboboxClearProps;
  'Combobox.Popup': ComboboxPopupProps;
  'Combobox.List': ComboboxListProps;
  'Combobox.Item': ComboboxItemProps;
  'Combobox.Media': ComboboxMediaProps;
  'Combobox.Label': ComboboxLabelProps;
  'Combobox.Detail': ComboboxDetailProps;
  'Combobox.SelectAll': ComboboxSelectAllProps;
  'Combobox.Separator': ComboboxSeparatorProps;
  'Combobox.ItemIndicator': ComboboxItemIndicatorProps;
  'Combobox.Empty': ComboboxEmptyProps;
}>;
