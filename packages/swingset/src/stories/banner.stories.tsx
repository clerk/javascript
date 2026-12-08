import type { BannerRootProps } from '@clerk/mosaic/components/banner';
import { Banner } from '@clerk/mosaic/components/banner';
import React from 'react';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './banner.stories?raw';

// StyleX has no runtime recipe to derive knobs from, so the variant surface is described
// here to drive the playground + prop table. Keys mirror `BannerRootProps`.
export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Banner',
  source: 'packages/mosaic/src/components/banner/banner.tsx',
  styles: {
    _variants: {
      color: { neutral: {}, warning: {}, negative: {}, positive: {} },
    },
    _defaultVariants: {
      color: 'neutral',
    },
  },
};

// Story functions accept Record<string,unknown> (knob values) and cast to BannerRootProps.
// The cast is unavoidable: knobs are dynamically typed; Banner.Root has a strict prop interface.
function knobsAsProps(props: Record<string, unknown>) {
  return props as unknown as BannerRootProps;
}

export function Default(props: Record<string, unknown>) {
  return (
    <Banner.Root {...knobsAsProps(props)}>
      <Banner.Label>Info banner</Banner.Label>
      <Banner.Description>Here is a tip for how this should work</Banner.Description>
    </Banner.Root>
  );
}

export function Colors() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Banner.Root color='positive'>
        <Banner.Label>Positive banner</Banner.Label>
        <Banner.Description>This is the description for a positive banner</Banner.Description>
      </Banner.Root>
      <Banner.Root color='negative'>
        <Banner.Label>Error banner</Banner.Label>
        <Banner.Description>
          Renew now to avoid service interruption or upgrade to a paid plan to continue using the service.
        </Banner.Description>
      </Banner.Root>
      <Banner.Root color='warning'>
        <Banner.Label>Warning banner</Banner.Label>
        <Banner.Description>
          Your payment could not be processed. Please check your payment method and try again.
        </Banner.Description>
      </Banner.Root>
      <Banner.Root color='neutral'>
        <Banner.Label>Info banner</Banner.Label>
        <Banner.Description>Here is a tip for how this should work</Banner.Description>
      </Banner.Root>
    </div>
  );
}

export function LabelOnly() {
  return (
    <Banner.Root color='warning'>
      <Banner.Label>Your trial ends in 3 days</Banner.Label>
    </Banner.Root>
  );
}

export function Announced() {
  return (
    <Banner.Root
      color='negative'
      role='alert'
    >
      <Banner.Label>Payment failed</Banner.Label>
      <Banner.Description>We could not charge your card. Update your payment method to continue.</Banner.Description>
    </Banner.Root>
  );
}

const bannerThemes = [
  { name: 'Default', style: {} },
  { name: 'Tall line height', style: { '--cl-text-sm-leading': '1.9' } },
  { name: 'Large text', style: { '--cl-text-sm-size': '1rem' } },
];

export function Theming() {
  const label = { fontSize: 12, color: '#71717a' } as const;
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'max-content 1fr', alignItems: 'start' }}>
      {bannerThemes.map(theme => (
        <React.Fragment key={theme.name}>
          <span style={label}>{theme.name}</span>
          <div style={theme.style}>
            <Banner.Root color='positive'>
              <Banner.Label>Domain verified</Banner.Label>
              <Banner.Description>Members with this email domain can now join automatically.</Banner.Description>
            </Banner.Root>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

export function Wrapping() {
  return (
    <div style={{ width: 240, resize: 'horizontal', overflow: 'auto' }}>
      <Banner.Root color='warning'>
        <Banner.Label>Your trial ends in 3 days. Upgrade to a paid plan to keep your production instance.</Banner.Label>
      </Banner.Root>
    </div>
  );
}
