import type { ComponentDoc } from '../../docs-schema';
import type { MenuProps } from '../../primitives/menu/menu-root';
import type {
  MenuCheckboxItemIndicatorProps,
  MenuCheckboxItemProps,
  MenuClearProps,
  MenuCollectionProps,
  MenuEmptyProps,
  MenuInputGroupProps,
  MenuInputProps,
  MenuItemProps,
  MenuLabelProps,
  MenuListProps,
  MenuMediaProps,
  MenuPopupProps,
  MenuRadioGroupProps,
  MenuRadioItemIndicatorProps,
  MenuRadioItemProps,
  MenuSeparatorProps,
  MenuTriggerProps,
} from './menu';

export default {
  name: 'Menu',
  description:
    'A dropdown of actions opened from a trigger. Handles focus, arrow keys and typeahead, and closes when an item is clicked.',
  useFor: [
    'a list of actions behind an ellipsis button',
    'a row or card overflow menu',
    'a destructive action among others, with `color="negative"`',
    'a setting toggled on or off, with `Menu.CheckboxItem`',
    'marking the current choice, such as the active account, with `Menu.RadioItem`',
    'a long list of choices filtered and ranked by a search input, with `Menu.Input`',
  ],
  keywords: [
    'menu',
    'dropdown',
    'overflow',
    'ellipsis',
    'more actions',
    'kebab',
    'checkbox',
    'radio',
    'checked',
    'filter',
    'search',
    'combobox',
  ],
  practices: [
    {
      do: true,
      text: 'Give every `Menu.Item` a `label` for typeahead. It is not rendered or announced, so the item also needs visible text in `Menu.Label`.',
    },
    {
      do: true,
      text: 'Put the item text in `Menu.Label`, not straight in `Menu.Item`, so it lines up and truncates.',
    },
    {
      do: true,
      text: 'Pass an `aria-label` to a `Menu.Trigger` with no children. The default ellipsis has no name.',
    },
    {
      do: true,
      text: 'Show a checked state with `Menu.CheckboxItem` or `Menu.RadioItem` and their indicator, not a checkmark in `Menu.Media`, so `aria-checked` announces it.',
    },
    {
      do: true,
      text: 'With `Menu.Input`, pass `items` and `itemToStringLabel` to `Menu.Root` and render them through `Menu.Collection` inside `Menu.List`. Put the input and `Menu.Clear` in `Menu.InputGroup`, and give each a localized `aria-label`.',
    },
    { do: false, text: 'Use it as a form field that picks a value. Use `Select` instead.' },
  ],
  parts: {
    'Menu.Root': {
      description: 'Holds the open state and placement. Renders no element.',
      props: {
        open: { type: 'boolean', doc: 'Whether the menu is open, when controlled.' },
        defaultOpen: { type: 'boolean', doc: 'Whether the menu starts open, when uncontrolled.', default: 'false' },
        onOpenChange: { type: '(open: boolean) => void', doc: 'Called with the new open state.' },
        placement: {
          type: 'Placement',
          doc: 'Side and alignment against the trigger.',
          default: "'bottom-start', or 'right-start' for a submenu",
        },
        sideOffset: {
          type: 'SideOffset',
          doc: 'Gap from the trigger in px, or `{ x, y }` per axis.',
          default: '4, or 0 for a submenu',
        },
        fallbackPlacements: {
          type: 'Placement[]',
          doc: 'Where the menu goes, in order, when `placement` does not fit.',
          default: 'the opposite side',
        },
        openOnHover: { type: 'boolean', doc: 'Also opens while the mouse rests on the trigger.', default: 'false' },
        inputValue: { type: 'string', doc: 'The text in `Menu.Input`, when controlled.' },
        defaultInputValue: {
          type: 'string',
          doc: 'The text in `Menu.Input` on mount, when uncontrolled.',
          default: "''",
        },
        onInputValueChange: {
          type: '(value: string) => void',
          doc: "Called with the new text, including `''` when the query resets after the menu closes.",
        },
        items: {
          type: 'readonly Item[]',
          doc: 'Every item. `Collection` renders the ones that match the text in `Menu.Input`, best match first: the whole label, then its start, then the start of a word, then anywhere. Case, accents and punctuation are ignored.',
        },
        itemToStringLabel: {
          type: '(item: Item) => string',
          doc: 'The label `items` are searched by. Required with `items`.',
        },
        filteredItems: {
          type: 'readonly Item[]',
          doc: 'The items `Collection` renders, in this order, in place of the built-in matching.',
        },
      },
    },
    'Menu.Trigger': {
      description:
        'Opens the menu. Renders a small neutral ghost `Button` with an ellipsis, or `children` as its label, or the `render` element.',
      slot: 'cl-menu-trigger',
      props: {
        focusableWhenDisabled: {
          type: 'boolean',
          doc: 'Keeps the default trigger in the tab order while disabled. A `render` trigger handles this itself.',
          default: 'false',
        },
      },
    },
    'Menu.Popup': {
      description: 'The floating, scrollable surface. Portals and positions itself.',
      slot: 'cl-menu-popup',
      props: {
        portalRoot: {
          type: "MenuPortalProps['root']",
          doc: 'The container the menu portals into.',
          default: '`document.body`',
        },
      },
    },
    'Menu.Item': {
      description: 'One action, as a `button`. What it shows is the `Menu.Media` and `Menu.Label` inside it.',
      slot: 'cl-menu-item',
      props: {
        label: { type: 'string', doc: 'The text typeahead matches on. Not rendered and not the accessible name.' },
        color: { type: "'neutral' | 'negative'", doc: '`neutral` or `negative`.', default: "'neutral'" },
        disabled: { type: 'boolean', doc: 'Disables the item and ignores its `onClick`.' },
        closeOnClick: { type: 'boolean', doc: 'Closes the menu after a click.', default: 'true' },
      },
    },
    'Menu.Media': {
      description:
        'A square column at either end of the row that centers an icon, image, avatar or spinner. Keeps its width while empty.',
      slot: 'cl-menu-item-media',
    },
    'Menu.Label': {
      description: 'The item text. Fills the space between the media at either end and cuts to one line.',
      slot: 'cl-menu-item-label',
    },
    'Menu.CheckboxItem': {
      description:
        'An item that toggles on and off, as a `button` with `role="menuitemcheckbox"`. Keeps the menu open on click by default.',
      slot: 'cl-menu-checkbox-item',
      props: {
        label: { type: 'string', doc: 'The text typeahead matches on. Not rendered and not the accessible name.' },
        checked: { type: 'boolean', doc: 'Whether the item is checked, when controlled.' },
        defaultChecked: {
          type: 'boolean',
          doc: 'Whether the item starts checked, when uncontrolled.',
          default: 'false',
        },
        onCheckedChange: { type: '(checked: boolean) => void', doc: 'Called with the new checked state.' },
        disabled: { type: 'boolean', doc: 'Disables the item and ignores its `onClick`.' },
        closeOnClick: { type: 'boolean', doc: 'Closes the menu after a click.', default: 'false' },
      },
    },
    'Menu.RadioGroup': {
      description: 'Holds the value of the radio items inside it. Name it with `aria-label`.',
      slot: 'cl-menu-radio-group',
      props: {
        value: { type: 'string', doc: "The checked item's value, when controlled." },
        defaultValue: { type: 'string', doc: "The checked item's value on mount, when uncontrolled." },
        onValueChange: {
          type: '(value: string) => void',
          doc: "Called with the picked item's value, even when it is already checked.",
        },
        disabled: { type: 'boolean', doc: 'Disables every item in the group.' },
      },
    },
    'Menu.RadioItem': {
      description:
        'An item that picks its group\'s value, as a `button` with `role="menuitemradio"`. Keeps the menu open on click by default.',
      slot: 'cl-menu-radio-item',
      props: {
        label: { type: 'string', doc: 'The text typeahead matches on. Not rendered and not the accessible name.' },
        value: { type: 'string', doc: 'The value the group takes when this item is picked.' },
        disabled: { type: 'boolean', doc: 'Disables the item and ignores its `onClick`.' },
        closeOnClick: { type: 'boolean', doc: 'Closes the menu after a click.', default: 'false' },
      },
    },
    'Menu.CheckboxItemIndicator': {
      description:
        'A square column in every row with a check in the secondary icon color, shown only while its checkbox item is checked.',
      slot: 'cl-menu-checkbox-item-indicator',
      props: {
        keepMounted: {
          type: 'boolean',
          doc: 'Keeps its column, with the check hidden, while unchecked, so labels line up. Pass `false` to render it only while checked.',
          default: 'true',
        },
        children: {
          type: 'ReactNode',
          doc: 'Replaces the check and stays visible while unchecked. A `Checkbox` placed here takes its checked state, disabled state and size from the item and never takes focus or a click.',
        },
        render: {
          type: '(props, state) => ReactElement | ReactElement',
          doc: "Replaces the element. A function also receives the item's `checked` and `disabled` state.",
        },
      },
    },
    'Menu.RadioItemIndicator': {
      description:
        'A square column in every row with a check in the secondary icon color, shown only while its radio item is checked.',
      slot: 'cl-menu-radio-item-indicator',
      props: {
        keepMounted: {
          type: 'boolean',
          doc: 'Keeps its column, with the check hidden, while unchecked, so labels line up. Pass `false` to render it only while checked.',
          default: 'true',
        },
        children: {
          type: 'ReactNode',
          doc: 'Replaces the check and stays visible while unchecked. A `Radio.Item` placed here takes its checked state, disabled state and size from the item and never takes focus or a click.',
        },
        render: {
          type: '(props, state) => ReactElement | ReactElement',
          doc: "Replaces the element. A function also receives the item's `checked` and `disabled` state.",
        },
      },
    },
    'Menu.Separator': {
      description: 'A full-width divider between groups of items. Hidden while `items` are filtered by a query.',
      slot: 'cl-menu-separator',
    },
    'Menu.InputGroup': {
      description:
        'The full-width search row above the scrolling items, with a search icon before `Menu.Input` and `Menu.Clear`. A `label`, so pressing the icon focuses the input.',
      slot: 'cl-menu-input-group',
    },
    'Menu.Input': {
      description:
        'Searches the root `items` as the user types. Each change highlights the best match, and focus stays in it while arrow keys move the highlight. Name it with `aria-label`.',
      slot: 'cl-menu-input',
    },
    'Menu.Clear': {
      description:
        "Empties `Menu.Input` and keeps focus in it. Stays mounted while the input is empty, hidden and marked `data-empty`, so the menu keeps its width. A transparent `Button` with an X, out of the tab order, with the default `aria-label` 'Clear'.",
      slot: 'cl-menu-clear',
    },
    'Menu.List': {
      description: 'Holds the items when the menu has a `Menu.Input`, and scrolls them under the search row.',
      slot: 'cl-menu-list',
    },
    'Menu.Empty': {
      description:
        'Shows its children when no root `items` match the query, and collapses otherwise. Keep it mounted, so the change is announced.',
      slot: 'cl-menu-empty',
    },
    'Menu.Collection': {
      description: 'Renders the root `items` that match the search, best match first. Renders no element.',
      props: {
        children: {
          type: '(item: Item) => ReactNode',
          doc: 'Renders one item. Annotate the parameter with the item type.',
        },
      },
    },
  },
  examples: [
    {
      title: 'An overflow menu',
      code: `
<Menu.Root>
  <Menu.Trigger aria-label='More actions' />
  <Menu.Popup>
    <Menu.Item label='Rename' onClick={onRename}>
      <Menu.Label>Rename</Menu.Label>
    </Menu.Item>
    <Menu.Separator />
    <Menu.Item label='Delete' color='negative' onClick={onDelete}>
      <Menu.Label>Delete</Menu.Label>
    </Menu.Item>
  </Menu.Popup>
</Menu.Root>
`,
    },
    {
      title: 'Picking the current account',
      code: `
<Menu.RadioGroup aria-label='Accounts' value={activeId} onValueChange={switchTo}>
  {accounts.map(account => (
    <Menu.RadioItem key={account.id} label={account.name} value={account.id} closeOnClick>
      <Menu.Label>{account.name}</Menu.Label>
      <Menu.RadioItemIndicator />
    </Menu.RadioItem>
  ))}
</Menu.RadioGroup>
`,
    },
    {
      title: 'Filtering the items',
      code: `
<Menu.Root items={members} itemToStringLabel={member => member.name}>
  <Menu.Trigger>Assign</Menu.Trigger>
  <Menu.Popup>
    <Menu.InputGroup>
      <Menu.Input aria-label='Filter members' placeholder='Search' />
      <Menu.Clear aria-label='Clear search' />
    </Menu.InputGroup>
    <Menu.Empty>No members found</Menu.Empty>
    <Menu.List>
      <Menu.Collection>
        {(member: Member) => (
          <Menu.Item key={member.id} label={member.name} onClick={() => assign(member.id)}>
            <Menu.Label>{member.name}</Menu.Label>
          </Menu.Item>
        )}
      </Menu.Collection>
    </Menu.List>
  </Menu.Popup>
</Menu.Root>
`,
    },
  ],
  related: ['ActionMenu', 'Select', 'Popover'],
} satisfies ComponentDoc<{
  'Menu.Root': MenuProps;
  'Menu.Trigger': MenuTriggerProps;
  'Menu.Popup': MenuPopupProps;
  'Menu.Item': MenuItemProps;
  'Menu.Media': MenuMediaProps;
  'Menu.Label': MenuLabelProps;
  'Menu.CheckboxItem': MenuCheckboxItemProps;
  'Menu.RadioGroup': MenuRadioGroupProps;
  'Menu.RadioItem': MenuRadioItemProps;
  'Menu.CheckboxItemIndicator': MenuCheckboxItemIndicatorProps;
  'Menu.RadioItemIndicator': MenuRadioItemIndicatorProps;
  'Menu.Separator': MenuSeparatorProps;
  'Menu.InputGroup': MenuInputGroupProps;
  'Menu.Input': MenuInputProps;
  'Menu.Clear': MenuClearProps;
  'Menu.Collection': MenuCollectionProps<unknown>;
  'Menu.List': MenuListProps;
  'Menu.Empty': MenuEmptyProps;
}>;
