import type { ComponentDoc } from '../../docs-schema';
import type { MenuArrowProps } from './menu-arrow';
import type { MenuCheckboxItemProps } from './menu-checkbox-item';
import type { MenuClearProps } from './menu-clear';
import type { MenuCollectionProps } from './menu-collection';
import type { MenuEmptyProps } from './menu-empty';
import type { MenuInputProps } from './menu-input';
import type { MenuItemProps } from './menu-item';
import type { MenuCheckboxItemIndicatorProps, MenuRadioItemIndicatorProps } from './menu-item-indicator';
import type { MenuListProps } from './menu-list';
import type { MenuPopupProps } from './menu-popup';
import type { MenuPortalProps } from './menu-portal';
import type { MenuPositionerProps } from './menu-positioner';
import type { MenuRadioGroupProps } from './menu-radio-group';
import type { MenuRadioItemProps } from './menu-radio-item';
import type { MenuProps } from './menu-root';
import type { MenuSeparatorProps } from './menu-separator';
import type { MenuTriggerProps } from './menu-trigger';

export default {
  name: 'Menu',
  description:
    'Headless, unstyled dropdown menu of actions, with arrow-key navigation, typeahead and nested submenus. Wires `role="menu"`, `role="menuitem"`, `menuitemcheckbox` and `menuitemradio` with `aria-checked`, and the trigger’s `aria-expanded`, `aria-haspopup` and `aria-controls`.',
  useFor: [
    'an actions menu opened from a button',
    'a dropdown of commands, such as edit, duplicate and delete',
    'a nested submenu inside a menu',
    'a menu that opens on hover',
    'a setting toggled on or off from a menu',
    'picking one option, such as the active account, from a menu',
    'a menu of items filtered and ranked by a search input',
  ],
  keywords: ['menu', 'dropdown', 'actions', 'context menu', 'submenu', 'kebab', 'overflow menu', 'filter', 'search'],
  practices: [
    { do: true, text: 'Pass `label` on every `Menu.Item`. Typeahead matches on it.' },
    {
      do: true,
      text: 'Nest a `Menu.Root` inside a `Menu.Popup` for a submenu. Its trigger becomes a `menuitem` that opens on hover.',
    },
    {
      do: true,
      text: 'Set `fallbackPlacements` for a menu opened inside another floating surface, so it does not flip onto that surface.',
    },
    {
      do: true,
      text: 'Animate with `data-starting-style` and `data-ending-style` on `Menu.Popup`. The popup unmounts once its exit transition ends.',
    },
    {
      do: true,
      text: 'Use `Menu.RadioItem` or `Menu.CheckboxItem` for an item that shows a selected state, so `aria-checked` announces it. Pass `closeOnClick` when picking one should close the menu.',
    },
    {
      do: true,
      text: 'With `Menu.Input`, pass `items` and `itemToStringLabel` to `Menu.Root` and render them through `Menu.Collection` inside `Menu.List`. Only `items` are filtered.',
    },
    { do: false, text: 'Pass `id` to `Menu.Positioner`. The primitive owns it to pair the trigger’s `aria-controls`.' },
    {
      do: false,
      text: 'Expect typing to filter a menu that opened on hover. A hover open leaves focus where it was, so the user clicks `Menu.Input` first.',
    },
    { do: false, text: 'Use it for arbitrary content or a form. Use `Popover` instead.' },
  ],
  parts: {
    'Menu.Root': {
      description:
        'Holds the open state, placement and list navigation. Renders no element. Nested inside another menu, it becomes a submenu.',
      props: {
        open: { type: 'boolean', doc: 'Whether the menu is open, when controlled.' },
        defaultOpen: {
          type: 'boolean',
          doc: 'Whether the menu is open on mount, when uncontrolled.',
          default: 'false',
        },
        onOpenChange: { type: '(open: boolean) => void', doc: 'Called with the new open state.' },
        placement: {
          type: 'Placement',
          doc: 'Where the menu sits against its trigger.',
          default: "'bottom-start', or 'right-start' for a submenu",
        },
        sideOffset: {
          type: 'SideOffset',
          doc: 'Gap to the trigger in px. `{ x, y }` sets one gap per axis.',
          default: '4, or 0 for a submenu',
        },
        fallbackPlacements: { type: 'Placement[]', doc: 'Placements to try, in order, when `placement` does not fit.' },
        openOnHover: {
          type: 'boolean',
          doc: 'Opens when a mouse rests on the trigger. A press still opens it and keeps it open.',
          default: 'false',
        },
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
        'A `button` that toggles the menu. Carries `data-open` or `data-closed`. Inside a parent menu it renders as `role="menuitem"`, and typeahead matches its text.',
    },
    'Menu.Input': {
      description:
        'A text `input` with `role="searchbox"` that searches the root `items`. While it is mounted the popup is a `dialog`, focus stays in the input, each change highlights the best match, and arrow keys move the highlight through `aria-activedescendant`. Typeahead is off. Name it with `aria-label`.',
    },
    'Menu.List': {
      description:
        'A `div` with `role="menu"` that holds the items when the menu has a `Menu.Input`. The input’s `aria-controls` points at it.',
    },
    'Menu.Empty': {
      description:
        'A polite `role="status"` `div` that renders its children only when no root `items` match the query. Keep it mounted, so the change is announced.',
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
    'Menu.Clear': {
      description:
        'A `button` that empties `Menu.Input` and keeps focus in it. Rendered only while the input has text. Labelled "Clear" and left out of the tab order.',
      props: {
        keepMounted: {
          type: 'boolean',
          doc: 'Keeps it in the DOM while the input is empty, marked `data-empty`.',
          default: 'false',
        },
      },
    },
    'Menu.Portal': {
      description: 'Portals its children while the menu is mounted.',
      props: {
        root: {
          type: 'HTMLElement | null | React.RefObject<HTMLElement | null>',
          doc: 'The element to portal into.',
          default: 'the `Portal` container',
        },
      },
    },
    'Menu.Positioner': {
      description:
        'The floating `div`, placed against the trigger. Carries `data-side` and the `--cl-anchor-*`, `--cl-available-*` and `--cl-transform-origin` variables. Manages focus and handles `Home` and `End`.',
    },
    'Menu.Popup': {
      description:
        'Wraps the items. Carries `data-open`, `data-closed`, `data-starting-style` and `data-ending-style`, and is inert while closing.',
    },
    'Menu.Item': {
      description:
        'A `button` with `role="menuitem"`. Carries `data-active` while focused and `data-disabled`. Clicking it closes the whole menu tree.',
      props: {
        label: { type: 'string', doc: 'The text typeahead matches on.' },
        disabled: { type: 'boolean', doc: 'Sets `aria-disabled` and skips `onClick`. The item stays focusable.' },
        closeOnClick: { type: 'boolean', doc: 'Whether a click closes the whole menu tree.', default: 'true' },
      },
    },
    'Menu.CheckboxItem': {
      description:
        'A `button` with `role="menuitemcheckbox"` that toggles `aria-checked` on click. Carries `data-checked` or `data-unchecked`. Keeps the menu open by default.',
      props: {
        checked: { type: 'boolean', doc: 'Whether the item is checked, when controlled.' },
        defaultChecked: {
          type: 'boolean',
          doc: 'Whether the item is checked on mount, when uncontrolled.',
          default: 'false',
        },
        onCheckedChange: { type: '(checked: boolean) => void', doc: 'Called with the new checked state.' },
        closeOnClick: { type: 'boolean', doc: 'Whether a click closes the whole menu tree.', default: 'false' },
      },
    },
    'Menu.RadioGroup': {
      description: 'A `div` with `role="group"` that holds the value of its radio items. Name it with `aria-label`.',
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
        'A `button` with `role="menuitemradio"`, checked when its `value` is the group\'s. Carries `data-checked` or `data-unchecked`. Keeps the menu open by default.',
      props: {
        value: { type: 'string', doc: 'The value the group takes when this item is picked.' },
        closeOnClick: { type: 'boolean', doc: 'Whether a click closes the whole menu tree.', default: 'false' },
      },
    },
    'Menu.CheckboxItemIndicator': {
      description: 'An `aria-hidden` `span` rendered only while its checkbox item is checked.',
      props: {
        keepMounted: {
          type: 'boolean',
          doc: 'Keeps it in the DOM while unchecked, marked `data-unchecked`.',
          default: 'false',
        },
      },
    },
    'Menu.RadioItemIndicator': {
      description: 'An `aria-hidden` `span` rendered only while its radio item is checked.',
      props: {
        keepMounted: {
          type: 'boolean',
          doc: 'Keeps it in the DOM while unchecked, marked `data-unchecked`.',
          default: 'false',
        },
      },
    },
    'Menu.Separator': {
      description: 'A `div` with `role="separator"` between items. Hidden while `items` are filtered by a query.',
    },
    'Menu.Arrow': { description: 'An optional `FloatingArrow` `svg` pointing at the trigger. Carries `data-side`.' },
  },
  examples: [
    {
      title: 'Actions menu',
      code: `
<Menu.Root>
  <Menu.Trigger>Actions</Menu.Trigger>
  <Menu.Positioner>
    <Menu.Popup>
      <Menu.Item label='Edit' onClick={onEdit}>
        Edit
      </Menu.Item>
      <Menu.Separator />
      <Menu.Item label='Delete' onClick={onDelete}>
        Delete
      </Menu.Item>
    </Menu.Popup>
  </Menu.Positioner>
</Menu.Root>
`,
    },
    {
      title: 'Filtered menu',
      code: `
<Menu.Root items={actions} itemToStringLabel={action => action.label}>
  <Menu.Trigger>Actions</Menu.Trigger>
  <Menu.Positioner>
    <Menu.Popup>
      <Menu.Input aria-label='Filter actions' />
      <Menu.Clear />
      <Menu.Empty>No actions found</Menu.Empty>
      <Menu.List>
        <Menu.Collection>
          {(action: Action) => (
            <Menu.Item key={action.id} label={action.label} onClick={action.run}>
              {action.label}
            </Menu.Item>
          )}
        </Menu.Collection>
      </Menu.List>
    </Menu.Popup>
  </Menu.Positioner>
</Menu.Root>
`,
    },
  ],
  related: ['Popover', 'Select', 'Portal'],
} satisfies ComponentDoc<{
  'Menu.Root': MenuProps;
  'Menu.Trigger': MenuTriggerProps;
  'Menu.Portal': MenuPortalProps;
  'Menu.Positioner': MenuPositionerProps;
  'Menu.Popup': MenuPopupProps;
  'Menu.Item': MenuItemProps;
  'Menu.CheckboxItem': MenuCheckboxItemProps;
  'Menu.RadioGroup': MenuRadioGroupProps;
  'Menu.RadioItem': MenuRadioItemProps;
  'Menu.CheckboxItemIndicator': MenuCheckboxItemIndicatorProps;
  'Menu.RadioItemIndicator': MenuRadioItemIndicatorProps;
  'Menu.Separator': MenuSeparatorProps;
  'Menu.Arrow': MenuArrowProps;
  'Menu.Input': MenuInputProps;
  'Menu.List': MenuListProps;
  'Menu.Empty': MenuEmptyProps;
  'Menu.Clear': MenuClearProps;
  'Menu.Collection': MenuCollectionProps<unknown>;
}>;
