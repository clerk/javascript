import type { ComponentDoc } from '../../docs-schema';
import type { SpanProps } from './span';

export default {
  name: 'Span',
  description: 'Inline text that inherits the surrounding typography and optionally overrides the color.',
  useFor: ['changing the color of a phrase within a sentence', 'inline text inside a description'],
  keywords: ['span', 'inline', 'text', 'typography', 'color'],
  practices: [{ do: true, text: 'Use `Text` when the inline copy needs its own size.' }],
  parts: {
    Span: {
      description: 'Renders a `span` and forwards its ref. Carries `data-color` when a color is set.',
      slot: 'cl-span',
      props: {
        color: {
          type: 'TypographyColor',
          doc: 'Overrides the inherited color with `foreground`, `foreground-secondary`, `brand`, `warning`, `negative` or `positive`.',
        },
      },
    },
  },
  examples: [
    {
      title: 'Highlight a phrase in a description',
      code: `
<EmptyState.Description>
  Managed under <Span color='foreground'>Access &gt; Connections</Span>
</EmptyState.Description>
`,
    },
  ],
  related: ['Text', 'EmptyState'],
} satisfies ComponentDoc<{ Span: SpanProps }>;
