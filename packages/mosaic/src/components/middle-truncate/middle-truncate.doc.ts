import type { ComponentDoc } from '../../docs-schema';
import type { MiddleTruncateProps } from './middle-truncate';

export default {
  name: 'MiddleTruncate',
  description:
    'Single-line text that truncates in the middle, keeping its last characters visible. While the text overflows, hovering or focusing it shows the full value in a tooltip.',
  useFor: [
    'an email, name or ID that may not fit its column',
    'text whose end tells values apart, such as an ID suffix or an email domain',
  ],
  keywords: ['truncate', 'middle truncation', 'ellipsis', 'overflow', 'email', 'id', 'tooltip'],
  practices: [
    {
      do: true,
      text: 'Pick `tail` so the part that tells values apart stays visible, such as the domain of an email.',
    },
    { do: false, text: 'Pass text with line breaks. It renders on one line only.' },
    { do: false, text: 'Wrap it in your own `Tooltip`. It shows the full value itself while the text overflows.' },
  ],
  parts: {
    MiddleTruncate: {
      description: 'Renders a `span` that fills the width it is given, and forwards its ref.',
      slot: 'cl-middle-truncate',
      props: {
        children: { type: 'string', doc: 'The full value.' },
        tail: { type: 'number', doc: 'How many characters to keep visible at the end. Emoji and flags count as one.' },
      },
    },
  },
  examples: [
    {
      title: 'An ID that keeps its last 6 characters',
      code: `
<MiddleTruncate tail={6}>{userId}</MiddleTruncate>
`,
    },
    {
      title: 'An email that keeps its domain',
      code: `
<MiddleTruncate tail={email.length - email.lastIndexOf('@')}>{email}</MiddleTruncate>
`,
    },
  ],
  related: ['Tooltip'],
} satisfies ComponentDoc<{ MiddleTruncate: MiddleTruncateProps }>;
