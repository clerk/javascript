import type { BadgeProps } from '@clerk/mosaic/components/badge';
import { Badge } from '@clerk/mosaic/components/badge';
import { Icon } from '@clerk/mosaic/components/icon';
import { Checkmark } from '@clerk/mosaic/icons/glyphs/checkmark';
import React from 'react';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './badge.stories?raw';

// StyleX has no runtime recipe to derive knobs from, so the variant surface is described
// here to drive the playground + prop table. Keys mirror `BadgeProps`.
export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Badge',
  source: 'packages/mosaic/src/components/badge/badge.tsx',
  styles: {
    _variants: {
      color: { primary: {}, neutral: {}, warning: {}, negative: {}, positive: {} },
    },
    _defaultVariants: {
      color: 'primary',
    },
  },
};

// Story functions accept Record<string,unknown> (knob values) and cast to BadgeProps.
// The cast is unavoidable: knobs are dynamically typed; Badge has a strict prop interface.
function knobsAsProps(props: Record<string, unknown>) {
  return props as unknown as BadgeProps;
}

export function Primary(props: Record<string, unknown>) {
  return <Badge {...knobsAsProps(props)}>Badge Label</Badge>;
}

export function Colors(props: Record<string, unknown>) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <Badge
        {...knobsAsProps(props)}
        color='primary'
      >
        Primary
      </Badge>
      <Badge
        {...knobsAsProps(props)}
        color='neutral'
      >
        Neutral
      </Badge>
      <Badge
        {...knobsAsProps(props)}
        color='warning'
      >
        Warning
      </Badge>
      <Badge
        {...knobsAsProps(props)}
        color='negative'
      >
        Negative
      </Badge>
      <Badge
        {...knobsAsProps(props)}
        color='positive'
      >
        Positive
      </Badge>
    </div>
  );
}

export function WithIcon(props: Record<string, unknown>) {
  return (
    <Badge
      {...knobsAsProps(props)}
      color='positive'
    >
      <Icon
        glyph={Checkmark}
        size='inherit'
      />
      Verified
    </Badge>
  );
}

const badgeThemes = [
  { name: 'Default', style: {} },
  { name: 'Large text', style: { '--cl-text-xs-size': '0.875rem' } },
];

export function Theming(props: Record<string, unknown>) {
  const label = { fontSize: 12, color: '#71717a', alignSelf: 'center' } as const;
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'max-content max-content', alignItems: 'center' }}>
      {badgeThemes.map(theme => (
        <React.Fragment key={theme.name}>
          <span style={label}>{theme.name}</span>
          <div style={{ ...theme.style, display: 'flex', gap: 8, alignItems: 'center' }}>
            <Badge
              {...knobsAsProps(props)}
              color='positive'
            >
              <Icon
                glyph={Checkmark}
                size='inherit'
              />
              Verified
            </Badge>
            <Badge {...knobsAsProps(props)}>Member</Badge>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}
