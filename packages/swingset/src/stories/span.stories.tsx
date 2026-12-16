import { EmptyState } from '@clerk/mosaic/components/empty-state';
import type { SpanProps } from '@clerk/mosaic/components/span';
import { Span } from '@clerk/mosaic/components/span';
import { Text } from '@clerk/mosaic/components/text';
import { ShieldCheck } from '@clerk/mosaic/icons/glyphs/shield-check';

import type { StoryMeta } from '@/lib/types';

export { default as __source } from './span.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Span',
  source: 'packages/mosaic/src/components/span/span.tsx',
  styles: {
    _variants: {
      color: {
        foreground: {},
        'foreground-secondary': {},
        brand: {},
        warning: {},
        negative: {},
        positive: {},
      },
    },
  },
};

function knobsAsProps(props: Record<string, unknown>) {
  return props as SpanProps;
}

export function Default(props: Record<string, unknown>) {
  return (
    <Text color='foreground-secondary'>
      Signed in as <Span {...knobsAsProps(props)}>alex@example.com</Span>
    </Text>
  );
}

export function InheritedSizing() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Text
        size='xs'
        color='foreground-secondary'
      >
        Signed in as <Span color='foreground'>alex@example.com</Span>
      </Text>
      <Text
        size='sm'
        color='foreground-secondary'
      >
        Signed in as <Span color='foreground'>alex@example.com</Span>
      </Text>
      <Text
        size='lg'
        color='foreground-secondary'
      >
        Signed in as <Span color='foreground'>alex@example.com</Span>
      </Text>
    </div>
  );
}

export function InlineEmphasis() {
  return (
    <EmptyState.Root>
      <EmptyState.Icon glyph={ShieldCheck} />
      <EmptyState.Label>SSO connection saved</EmptyState.Label>
      <EmptyState.Description>
        This connection is configured and can be managed under <Span color='foreground'>Access &gt; Connections</Span>
      </EmptyState.Description>
    </EmptyState.Root>
  );
}
