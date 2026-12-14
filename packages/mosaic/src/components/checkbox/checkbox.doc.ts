import type { ComponentDoc } from '../../docs-schema';
import type { CheckboxProps } from './checkbox';

export default {
  name: 'Checkbox',
  description:
    'A native `input type="checkbox"` with a styled indicator for checked and indeterminate. Inside a `Field` it takes the field\'s id, `disabled`, `required` and ARIA wiring.',
  useFor: [
    'a checkbox in a form',
    'a select-all checkbox with an indeterminate state',
    'a row selection checkbox',
    'fields that show only while a checkbox is checked, with `Field.Details`',
  ],
  keywords: ['checkbox', 'check', 'toggle', 'indeterminate', 'select all', 'input'],
  practices: [
    { do: true, text: 'Put it in a `Field` with a `Field.Label` so it gets a label and its messages.' },
    { do: true, text: 'Use `indeterminate` for a select-all when only some rows are selected.' },
    {
      do: true,
      text: 'Show fields that belong to the checkbox in a `Field.Details` last in its `Field.Content`, and wrap each control inside it in its own `Field.Root`.',
    },
    {
      do: false,
      text: 'Expect `xstyle` to reach the input. It styles the wrapper (`cl-checkbox`); every other prop and the ref go to the input.',
    },
  ],
  parts: {
    Checkbox: {
      description:
        'A wrapper `span` around the input (`cl-checkbox-input`) and two indicators (`cl-checkbox-indicator` with `data-state`). The wrapper carries `data-size` and `data-disabled`.',
      slot: 'cl-checkbox',
      props: {
        size: { type: "'sm' | 'md'", doc: '`sm` or `md`.', default: "'md'" },
        indeterminate: { type: 'boolean', doc: 'Sets the input to its indeterminate state.', default: 'false' },
      },
    },
  },
  examples: [
    {
      title: 'In a field',
      code: `
<Field.Root orientation='horizontal'>
  <Checkbox checked={accepted} onChange={e => setAccepted(e.target.checked)} />
  <Field.Content>
    <Field.Label>{m.acceptTerms}</Field.Label>
  </Field.Content>
</Field.Root>
`,
    },
    {
      title: 'Fields revealed by the checkbox',
      code: `
<Field.Root orientation='horizontal'>
  <Checkbox />
  <Field.Content>
    <Field.Label>Limit membership</Field.Label>
    <Field.Details>
      <Field.Root>
        <Field.Label>Maximum members</Field.Label>
        <Input type='number' />
      </Field.Root>
    </Field.Details>
  </Field.Content>
</Field.Root>
`,
    },
  ],
  related: ['Field', 'useForm'],
  exports: {
    CheckboxContext: {
      description: 'Sets default props for every `Checkbox` inside it. A prop set on the checkbox wins.',
    },
  },
} satisfies ComponentDoc<{ Checkbox: CheckboxProps }>;
