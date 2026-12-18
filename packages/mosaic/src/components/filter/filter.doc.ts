import type { ComponentDoc } from '../../docs-schema';
import type {
  FilterAddProps,
  FilterBarProps,
  FilterChipFieldProps,
  FilterChipOperatorProps,
  FilterChipProps,
  FilterChipRemoveProps,
  FilterChipValueProps,
  FilterClearProps,
  FilterListProps,
  FilterRootProps,
} from './filter';
import type { FilterEditorProps } from './filter-editor';

export default {
  name: 'Filter',
  description:
    'A filter builder for the space above a table or list. Each condition is a field, an operator and a value, shown as a chip whose parts open their own menus. `Filter.Root` owns the conditions; the parts read them, so a custom chip or toolbar composes the same parts. Option fields are picked from a submenu of `Filter.Add` and apply as they are checked, and unchecking the last option stops applying the filter. Text, number and date fields open an editor that applies on submit. Escape discards the edit, and a draft that is closed without a value is dropped.',
  useFor: [
    'narrowing the rows of a table, such as members by role or join date',
    'several conditions on different fields at once',
    'conditions that are kept in the URL or sent to an API as plain data',
  ],
  keywords: ['filter', 'filters', 'condition', 'query builder', 'facet', 'chip', 'table filter', 'search'],
  practices: [
    {
      do: true,
      text: 'Keep `value` in state you own when the conditions go to the server or the URL, and pass it to `Filter.Root` with `onValueChange`.',
    },
    { do: true, text: 'Filter rows on the client with `Filter.matches`, or map the conditions to API parameters.' },
    { do: true, text: 'Give each field a `type` that fits its data, so it gets the right operators and editor.' },
    {
      do: true,
      text: 'Narrow a field with `operators` when the data source cannot answer every operator of its type.',
    },
    { do: false, text: 'Render chip parts outside `Filter.List`. They throw.' },
    { do: false, text: 'Expect `value` to hold drafts. It holds only complete conditions.' },
  ],
  parts: {
    'Filter.Root': {
      description:
        'Owns the conditions, the drafts and which chip is being edited. Renders no element of its own besides a polite live region that announces added, changed and removed filters.',
      props: {
        fields: {
          type: 'readonly FilterField[]',
          doc: 'The fields a condition can use. Each has an `id`, a `label` and a `type` of `option`, `text`, `number`, `date` or `boolean`.',
        },
        value: { type: 'FilterCondition[]', doc: 'The applied conditions, when controlled.' },
        defaultValue: { type: 'FilterCondition[]', doc: 'The applied conditions on mount.', default: '[]' },
        onValueChange: {
          type: '(value: FilterCondition[]) => void',
          doc: 'Called when a condition is applied, changed or removed. Drafts do not call it.',
        },
        disabled: { type: 'boolean', doc: 'Disables every part.', default: 'false' },
      },
    },
    'Filter.Add': {
      description:
        'A button that opens the field menu. Option fields open a submenu of checkboxes; other fields add a draft and open its editor. A field without `allowMultiple` opens its existing chip instead of adding a second.',
      slot: 'cl-filter-add',
    },
    'Filter.Bar': {
      description: 'A `div` holding `Filter.List` and `Filter.Clear` by default. Renders nothing without conditions.',
      slot: 'cl-filter-bar',
    },
    'Filter.List': {
      description:
        'A `group` of chips, one per condition and draft. Pass a function as children to render a custom chip per condition. Renders nothing when empty.',
      slot: 'cl-filter-list',
      props: {
        children: {
          type: '(condition: FilterCondition) => ReactNode',
          doc: 'Renders one chip. Defaults to `Filter.Chip`.',
        },
      },
    },
    'Filter.Chip': {
      description:
        'A `group` named by its summary, such as "Role is any of Admin, Member". Backspace or Delete on one of its buttons removes it. Carries `data-field` and `data-draft`.',
      slot: 'cl-filter-chip',
    },
    'Filter.ChipField': { description: "The field's icon and label.", slot: 'cl-filter-chip-field' },
    'Filter.ChipOperator': {
      description:
        'A menu of the operators the field allows. Plain text when there is only one. Option fields switch between the singular and plural form as values are added.',
      slot: 'cl-filter-chip-operator',
    },
    'Filter.ChipValue': {
      description:
        'The formatted value, which opens the editor for the field type: checkboxes for options, yes and no for booleans, and `Filter.Editor` in a popover otherwise. Carries `data-empty` on a draft.',
      slot: 'cl-filter-chip-value',
    },
    'Filter.ChipRemove': {
      description: 'Removes the condition and moves focus to the next chip, or to `Filter.Add` after the last.',
      slot: 'cl-filter-chip-remove',
    },
    'Filter.Editor': {
      description:
        "A `form` with the input for a text, number or date value, two for `between`, and an Apply button. A value outside the field's `min`, `max` or `step` keeps it open, marks the input invalid and explains why under it. Rendered by `Filter.ChipValue`; render it yourself inside a custom value popover.",
      slot: 'cl-filter-editor',
    },
    'Filter.Clear': {
      description: 'Removes every condition and moves focus to `Filter.Add`. Renders nothing without conditions.',
      slot: 'cl-filter-clear',
    },
  },
  exports: {
    'Filter.useFilter': {
      description: 'Reads the fields and conditions of the nearest `Filter.Root`, with `add`, `remove` and `clear`.',
    },
    'Filter.useFilterChip': {
      description:
        'Reads the condition of the nearest chip, with `setOperator`, `setValue`, `setEditing`, `finish` and `remove`, for building a custom chip part.',
    },
    'Filter.matches': {
      description:
        'Returns whether a row passes every complete condition: `Filter.matches(conditions, { fields, getValue })`.',
    },
  },
  examples: [
    {
      title: 'Filters above a table',
      code: `
const fields: FilterField[] = [
  { id: 'role', label: m.role, type: 'option', options: roles },
  { id: 'name', label: m.name, type: 'text' },
  { id: 'joined', label: m.joined, type: 'date' },
];
const [filters, setFilters] = useState<FilterCondition[]>([]);
const rows = members.filter(member =>
  Filter.matches(filters, { fields, getValue: field => member[field] }),
);

<Filter.Root fields={fields} value={filters} onValueChange={setFilters}>
  <Table.Toolbar>
    <Filter.Add />
  </Table.Toolbar>
  <Filter.Bar />
</Filter.Root>
`,
    },
    {
      title: 'A custom chip',
      code: `
<Filter.List>
  {() => (
    <Filter.Chip>
      <Filter.ChipField />
      <Filter.ChipValue />
      <Filter.ChipRemove />
    </Filter.Chip>
  )}
</Filter.List>
`,
    },
  ],
  related: ['Table', 'Menu', 'Popover'],
} satisfies ComponentDoc<{
  'Filter.Root': FilterRootProps;
  'Filter.Add': FilterAddProps;
  'Filter.Bar': FilterBarProps;
  'Filter.List': FilterListProps;
  'Filter.Chip': FilterChipProps;
  'Filter.ChipField': FilterChipFieldProps;
  'Filter.ChipOperator': FilterChipOperatorProps;
  'Filter.ChipValue': FilterChipValueProps;
  'Filter.ChipRemove': FilterChipRemoveProps;
  'Filter.Editor': FilterEditorProps;
  'Filter.Clear': FilterClearProps;
}>;
