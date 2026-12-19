import type { ComponentDoc } from '../../docs-schema';
import type { TextareaProps } from './textarea';

export default {
  name: 'Textarea',
  description:
    'A multiline text control that sizes to its content until resized vertically. It inherits its label, description and validation state from Field.',
  useFor: ['a multiline description', 'pasting a certificate'],
  keywords: ['textarea', 'multiline', 'form control'],
  practices: [{ do: true, text: 'Use Field.Label to give the control an accessible name.' }],
  parts: {
    Textarea: {
      description: 'Forwards native textarea props and the ref.',
      slot: 'cl-textarea',
      props: {
        size: {
          type: "'sm' | 'md' | 'lg'",
          doc: 'Matches the typography and corners of Input.',
          default: "From `InputContext`, which a relaxed `Card` sets to `'lg'`, else `'md'`",
        },
        rows: { type: 'number', doc: 'Minimum number of visible lines.', default: '4' },
      },
    },
  },
  examples: [
    {
      title: 'A certificate field',
      code: `
<Field.Root>
  <Field.Label>X.509 Certificate</Field.Label>
  <Textarea spellCheck={false} />
</Field.Root>
`,
    },
  ],
  related: ['Field', 'Input'],
} satisfies ComponentDoc<{ Textarea: TextareaProps }>;
