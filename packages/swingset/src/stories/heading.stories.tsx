import type { HeadingProps } from '@clerk/mosaic/components/heading';
import { Heading, HeadingLevelContext, HeadingLevelProvider } from '@clerk/mosaic/components/heading';
import type { ReactNode } from 'react';
import { useContext } from 'react';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './heading.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Heading',
  source: 'packages/mosaic/src/components/heading/heading.tsx',
  styles: {
    _variants: {
      size: { xs: {}, sm: {}, base: {}, lg: {}, xl: {}, '2xl': {} },
      color: {
        brand: {},
        foreground: {},
        'foreground-secondary': {},
        warning: {},
        negative: {},
        positive: {},
      },
    },
    _defaultVariants: {
      size: 'base',
      color: 'foreground',
    },
  },
};

// Story functions accept Record<string,unknown> (knob values) and cast to HeadingProps.
// The cast is unavoidable: knobs are dynamically typed; Heading has a strict prop interface.
function knobsAsProps(props: Record<string, unknown>) {
  return props as unknown as HeadingProps;
}

export function Default(props: Record<string, unknown>) {
  return <Heading {...knobsAsProps(props)}>This is a heading</Heading>;
}

export function Sizes(props: Record<string, unknown>) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Heading
        {...knobsAsProps(props)}
        size='xs'
      >
        Extra small heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        size='sm'
      >
        Small heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        size='base'
      >
        Base heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        size='lg'
      >
        Large heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        size='xl'
      >
        Extra large heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        size='2xl'
      >
        2XL heading
      </Heading>
    </div>
  );
}

export function Colors(props: Record<string, unknown>) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Heading
        {...knobsAsProps(props)}
        color='brand'
      >
        Brand heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        color='foreground'
      >
        Foreground heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        color='foreground-secondary'
      >
        Foreground secondary heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        color='warning'
      >
        Warning heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        color='negative'
      >
        Negative heading
      </Heading>
      <Heading
        {...knobsAsProps(props)}
        color='positive'
      >
        Positive heading
      </Heading>
    </div>
  );
}

function LevelHeading({ children }: { children: ReactNode }) {
  const level = useContext(HeadingLevelContext);
  return (
    <Heading level={level}>
      {children} (h{level})
    </Heading>
  );
}

export function Levels() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <LevelHeading>Profile</LevelHeading>
      <HeadingLevelProvider>
        <LevelHeading>Page</LevelHeading>
        <HeadingLevelProvider>
          <LevelHeading>Section</LevelHeading>
        </HeadingLevelProvider>
      </HeadingLevelProvider>
    </div>
  );
}
