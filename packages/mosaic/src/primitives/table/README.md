# Table

A native `<table>` with optional row actions, selection, sorting, reordering and expandable tree rows. `Table.Root` owns the selection, expanded and sort state; `Table.Body` renders a row per item. Behavior follows [React Aria's Table](https://react-aria.adobe.com/Table) and the [Tree grid](https://www.w3.org/WAI/ARIA/apg/patterns/treegrid/) pattern.

## When to Use

- Tabular data where rows open a page, run an action, can be selected, sorted or reordered, or have child rows (for example, logs).
- A plain data table with none of these stays a plain `<table>` with no grid role or keyboard navigation.

## Usage

```tsx
import { Table } from '@/primitives/table';

<Table.Root
  aria-label='Logs'
  selectionMode='multiple'
  sort={sort}
  onSortChange={setSort}
>
  <Table.Header>
    <Table.Column>
      <Table.SelectionCheckbox aria-label='Select all' />
    </Table.Column>
    <Table.Column
      value='message'
      sortable
      rowHeader
    >
      Message
    </Table.Column>
  </Table.Header>
  <Table.Body
    items={logs}
    itemToStringValue={log => log.id}
    itemToChildren={log => log.children}
    renderEmptyState={() => 'No logs'}
  >
    {log => (
      <Table.Row href={`/logs/${log.id}`}>
        <Table.Cell>
          <Table.SelectionCheckbox aria-label='Select' />
        </Table.Cell>
        <Table.Cell>
          <Table.ExpandButton aria-label='Expand'>▸</Table.ExpandButton>
          {log.message}
        </Table.Cell>
      </Table.Row>
    )}
  </Table.Body>
</Table.Root>;
```

Mark the column that names each row with `rowHeader`. Its cells render as `<th scope="row">`, and each row takes its accessible name from them. The selection checkbox, drag handle and expand button add the row header after their own `aria-label`, so `aria-label='Select'` reads "Select GET /v1/me". The drag handle requires an `aria-label`. The checkbox and expand button can use the row header alone. The header checkbox has no row header, so give it an `aria-label`.

### Tree rows

Pass `itemToChildren` to `Table.Body` to make the table a tree grid. The children of an expanded row render right after it. Use `--table-row-depth` to indent them, and `expandable` on `Table.Row` for a row whose children are not loaded yet.

### Row actions

Pass `onClick` or `href` (with `target`, `rel` and `download`) to `Table.Row`. The row runs the action on click and on Enter, without a link or button in a cell. Clicks on buttons, links, inputs and portaled content inside the row do not run it. `href` keeps the modifier keys, so Cmd/Ctrl-click opens a new tab.

### Selection

Set `selectionMode` to `'single'`, `'multiple'` or `'none'`. With nothing selected, clicking an actionable row runs its action. Once any row is selected, clicking a row toggles its selection instead. Shift-click selects a range. Select all covers the visible rows that are not disabled.

### Sorting

Give a column a `value` and `sortable`. Activating its header sorts by it ascending, and activating it again flips the direction. The table does not reorder the items; sort them yourself or on the server.

### Reordering

Give `Table.Body` an `onReorder` callback and give each row a `Table.DragHandle` in its own cell. Use stable, unique values from `itemToStringValue`. Set local state to the proposed `items` inside `onReorder`, before awaiting any save. If the next render ignores the proposal, the table restores the displayed order and announces cancellation.

```tsx
const [items, setItems] = useState(['Review', 'Approve', 'Publish']);

<Table.Root aria-label='Steps'>
  <Table.Header>
    <Table.Column>Move</Table.Column>
    <Table.Column rowHeader>Step</Table.Column>
  </Table.Header>
  <Table.Body
    items={items}
    itemToStringValue={item => item}
    onReorder={({ items }) => setItems(items)}
  >
    {item => (
      <Table.Row>
        <Table.Cell>
          <Table.DragHandle aria-label='Move'>≡</Table.DragHandle>
        </Table.Cell>
        <Table.Cell>{item}</Table.Cell>
      </Table.Row>
    )}
  </Table.Body>
</Table.Root>;
```

`onReorder` runs once for a drop that changes the order. Its `TableReorderEvent<Item>` contains the original records in a new `items` array. To save the full order, use `order`, the list of all row IDs. To save just the move, use `keys` (the moved IDs in display order) and `target`. The `target.key` identifies a neighboring row outside the moving group and `target.dropPosition` is `'before'` or `'after'`.

Reordering is local to a flat table. Passing `itemToChildren` turns it off. If a column sort determines the display order, omit `onReorder` until the user returns to manual order.

- Drag from the handle to the upper or lower half of a row to insert before or after it. Disabled rows cannot move by their own handles, but you can insert next to them, even at either end. The row follows the pointer vertically. The styled table fills the destination gap and slides neighbors aside. Hold near a scroll edge to reach more rows. Drop over the header to insert at the start. Releasing outside the table cancels.
- Click or tap one handle and then another to move to that position. For a specific gap, click or tap the upper or lower half of a destination row away from its controls.
- With multiple selection, starting on a selected row moves the enabled selection together. The first arrow key gathers a split selection at the grabbed row. Starting on an unselected row moves only that row. Selection stays intact.
- With the handle focused, press Enter or Space to pick up, Up or Down to choose a gap, and Enter or Space to drop. The focused row previews the proposed position while the original order stays in the DOM. Home and End reach the first and last gaps. Escape cancels and Tab leaves the drag. The handle keeps focus on drop.

Pass `dragMessages` to `Table.Body` to override the English handle `instructions`, action labels (`before(name)`, `after(name)`, `cancel`, `drop`) and live announcements (`pickedUp(count, info)`, `moved(destination, info)`, `dropped(name, dropPosition, info)`, `canceled`). The `destination` is the localized `before` or `after` label, or an empty string at the original gap.

In `info`, `position` is the grabbed row’s one-based position in the displayed order, `total` counts all rows and `count` counts the rows moving together. For example, if you grab the second row of a selection and move the group to the top, `position` is 2.

The shared `useDragAndDrop` hook in [primitive hooks](../hooks/use-drag-and-drop.tsx) follows [React Aria’s collection reordering](https://react-aria.adobe.com/dnd#reordering-items). A [dedicated handle](https://react-aria.adobe.com/dnd#drag-handle) leaves text, links and other cell controls available. The click and tap path provides the [single-pointer alternative to dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html). The hook owns the gesture, insertion points and announcements.

To use the hook in another Mosaic collection, pass the displayed IDs as `values`, plus `onReorder` and any `selection` and `disabledValues`. Provide the returned `items` through `CompositeItemsContext` and register each item with `useCompositeItem(value)`. Put the items in one vertical stack under a common parent. The hook uses `translate` on the items during the gesture and restores it afterward. Spread `dragAndDrop.getHandleProps(value)` onto a named button, expose `dragAndDrop.keys` and `dragAndDrop.target` for styling, and render `feedback` beside the collection. The table also routes clicks on non-interactive row content to `dragAndDrop.dropOnItem`.

## Parts

| Part                      | Default Element         | Description                                                |
| ------------------------- | ----------------------- | ---------------------------------------------------------- |
| `Table.Root`              | `<table>`               | Owns selection, expanded and sort state, and keyboard nav  |
| `Table.Header`            | `<thead>`               | Header, wraps its columns in a `<tr>`                      |
| `Table.Column`            | `<th scope="col">`      | Column header, optionally sortable                         |
| `Table.Body`              | `<tbody>`               | Renders a row per visible item, or the empty state         |
| `Table.Row`               | `<tr>`                  | Body row, with optional action, selection and tree state   |
| `Table.Cell`              | `<td>`                  | Cell. `<th scope="row">` in a `rowHeader` column.          |
| `Table.SelectionCheckbox` | `<input type=checkbox>` | Selects its row, or all rows when inside `Table.Header`    |
| `Table.DragHandle`        | `<button>`              | Moves a row or the selected rows in a flat table           |
| `Table.ExpandButton`      | `<button>`              | Toggles its row's children. Renders only if it can expand. |

## Props

### `Table.Root`

| Prop                | Type                               | Default  | Description                                 |
| ------------------- | ---------------------------------- | -------- | ------------------------------------------- |
| `selectionMode`     | `'none' \| 'single' \| 'multiple'` | `'none'` | How many rows can be selected               |
| `selection`         | `string[]`                         | —        | Selected row values (controlled)            |
| `defaultSelection`  | `string[]`                         | `[]`     | Selected row values on mount (uncontrolled) |
| `onSelectionChange` | `(selection: string[]) => void`    | —        | Called when the selection changes           |
| `expanded`          | `string[]`                         | —        | Expanded row values (controlled)            |
| `defaultExpanded`   | `string[]`                         | `[]`     | Expanded row values on mount (uncontrolled) |
| `onExpandedChange`  | `(expanded: string[]) => void`     | —        | Called when a row expands or collapses      |
| `sort`              | `TableSort \| null`                | —        | Sorted column and direction (controlled)    |
| `defaultSort`       | `TableSort \| null`                | `null`   | Sorted column and direction on mount        |
| `onSortChange`      | `(sort: TableSort) => void`        | —        | Called when a sortable column is activated  |

`TableSort` is `{ column: string; direction: 'ascending' | 'descending' }`.

### `Table.Column`

| Prop        | Type      | Default | Description                                                    |
| ----------- | --------- | ------- | -------------------------------------------------------------- |
| `value`     | `string`  | —       | Identifies the column in the sort state                        |
| `sortable`  | `boolean` | `false` | Sorts by this column on activation. Needs `value`.             |
| `rowHeader` | `boolean` | `false` | Renders the column's cells as row headers that name their rows |

### `Table.Body`

| Prop                | Type                                       | Default      | Description                                           |
| ------------------- | ------------------------------------------ | ------------ | ----------------------------------------------------- |
| `items`             | `Item[]`                                   | — (required) | The records to render                                 |
| `itemToStringValue` | `(item: Item) => string`                   | — (required) | Stable row ID for selection, expansion and reordering |
| `onReorder`         | `(event: TableReorderEvent<Item>) => void` | —            | Enables and reports row reordering                    |
| `dragMessages`      | `Partial<TableDragMessages>`               | English      | Accessible instructions and announcements             |
| `itemToChildren`    | `(item: Item) => Item[] \| undefined`      | —            | An item's child items. Makes the table a tree grid.   |
| `children`          | `(item: Item) => ReactNode`                | — (required) | Renders the row for an item                           |
| `renderEmptyState`  | `() => ReactNode`                          | —            | Rendered in one cell spanning every column when empty |

### `Table.Row`

| Prop         | Type                | Default | Description                                                |
| ------------ | ------------------- | ------- | ---------------------------------------------------------- |
| `disabled`   | `boolean`           | `false` | Removes the row from navigation, selection and its action  |
| `expandable` | `boolean`           | `false` | Lets the row expand before its children are loaded         |
| `onClick`    | `(event) => void`   | —       | Row action                                                 |
| `href`       | `string`            | —       | Row link. `onClick` runs first and can `preventDefault()`. |
| `target`     | `string`            | —       | Link target                                                |
| `rel`        | `string`            | —       | Link rel                                                   |
| `download`   | `boolean \| string` | —       | Link download                                              |

All parts accept a `render` prop for polymorphic rendering and standard HTML attributes for their default element. Every part throws outside `Table.Root`, and `Table.Row` also throws when it is not rendered by the children function of `Table.Body`.

## Keyboard Navigation

Navigation turns on when the table has row actions, selection, sortable columns, reordering or tree rows. A [drag handle](#reordering) takes over the movement keys during a drag. Rows and cells are both focusable, and the table is one tab stop.

| Key                      | Action                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `ArrowDown` / `ArrowUp`  | Next / previous row (or cell in the same column). Skips disabled rows.                                     |
| `ArrowRight`             | On a collapsed row, expand it. Otherwise move into the first cell, then along the cells.                   |
| `ArrowLeft`              | On an expanded row, collapse it. On a child row, move to its parent. From the first cell, back to the row. |
| `Home` / `End`           | First / last row, or first / last cell in the row                                                          |
| `Ctrl+Home` / `Ctrl+End` | First / last cell in the table                                                                             |
| `Enter`                  | Run the row action, or toggle selection if the row has none. On a cell with controls, focus them.          |
| `Enter` / `Space`        | On a sortable column header, sort by it                                                                    |
| `F2`                     | Focus the controls in the focused cell                                                                     |
| `Escape`                 | Leave a cell's controls, or clear the selection                                                            |
| `Space`                  | Toggle the row's selection. `Shift+Space` selects a range.                                                 |
| `Ctrl+A` / `Cmd+A`       | Select all rows (multiple mode)                                                                            |

Left and right swap in right-to-left layouts. A cell with a single button or link focuses that control directly.

## Data Attributes

| Attribute             | Applies To                         | Description                                                                               |
| --------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------- |
| `data-drag-preview`   | Row                                | The row following the pointer. Give it an opaque background and raise its stacking order. |
| `data-drag-shift`     | Row                                | A row shifted into its proposed position during a pointer or keyboard move.               |
| `data-drag-count`     | DragHandle                         | Number of rows carried together for a multi-row move                                      |
| `data-dragging`       | Row                                | Present on every row being moved                                                          |
| `data-drop-position`  | Row                                | `before` or `after` on the current drop target                                            |
| `data-selected`       | Row                                | Present when the row is selected                                                          |
| `data-disabled`       | Row, SelectionCheckbox, DragHandle | Present when disabled                                                                     |
| `data-expanded`       | Row, ExpandButton                  | Present when the row is expanded                                                          |
| `data-collapsed`      | ExpandButton                       | Present when the row is collapsed                                                         |
| `data-actionable`     | Row                                | Present when the row has an action                                                        |
| `data-checked`        | SelectionCheckbox                  | Present when checked                                                                      |
| `data-indeterminate`  | SelectionCheckbox                  | Present when some rows are selected                                                       |
| `data-sortable`       | Column                             | Present when the column is sortable                                                       |
| `data-sort-direction` | Column                             | `ascending` or `descending` when the table is sorted by the column                        |

## CSS Variables

| Property               | Applies To | Value                                                           |
| ---------------------- | ---------- | --------------------------------------------------------------- |
| `--cl-layout-duration` | Row        | Duration of the shift and drop animations. Omit to skip motion. |
| `--cl-layout-easing`   | Row        | Easing of the shift and drop animations                         |
| `--cl-drag-height`     | Body       | Height of the row being dragged, in pixels                      |
| `--cl-drag-offset`     | Body       | Top of the moving row relative to the body, in pixels           |
| `--cl-drop-height`     | Body       | Height of the full group’s landing area, in pixels              |
| `--cl-drop-offset`     | Body       | Top of the landing area relative to the body, in pixels         |
| `--table-row-depth`    | Row        | The row's depth, `0` for top-level rows                         |

## ARIA

- Root: `role="treegrid"` with `itemToChildren`, `role="grid"` with actions, selection, reordering or sortable columns, none otherwise. `aria-multiselectable` in multiple mode.
- Row: `aria-labelledby` its row header cells, `aria-selected` when selectable, `aria-disabled`. In a tree grid also `aria-level`, `aria-posinset`, `aria-setsize` and `aria-expanded`.
- Column: `aria-sort` when sortable: the direction on the sorted column, `none` on the others.
- SelectionCheckbox: labelled by its `aria-label` plus the row header.
- DragHandle takes a required `aria-label` followed by its row header. It renders only when reordering is enabled.
- ExpandButton: labelled by its `aria-label` plus the row header, `aria-expanded`, and `tabIndex={-1}` because the row's arrow keys expand and collapse it.
