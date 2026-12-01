import { ApplicationLogo } from '@clerk/mosaic/blocks/application-logo';
import { Card } from '@clerk/mosaic/components/card';
import React from 'react';

import type { StoryMeta } from '@/lib/types';

export { default as __source } from './application-logo.stories?raw';

export const meta: StoryMeta = {
  group: 'Blocks',
  status: 'stable',
  title: 'Application Logo',
  source: 'packages/mosaic/src/blocks/application-logo/application-logo.tsx',
};

const symbol = 'https://clerk.com/v2/downloads/symbol-primary.svg';
const logotype = 'https://clerk.com/v2/downloads/logotype-full-primary.svg';

function Example({ logoElement }: { logoElement: React.ReactNode }) {
  return (
    <Card.Root>
      {logoElement}
      <Card.Header>
        <Card.Title>Sign in to Clerk</Card.Title>
        <Card.Description>Welcome back! Please sign in to continue</Card.Description>
      </Card.Header>
    </Card.Root>
  );
}

/**
 * A square logo, linked to the application's home URL.
 */
export function Default() {
  return (
    <Example
      logoElement={
        <ApplicationLogo
          src={symbol}
          alt='Clerk'
          href='https://example.com'
        />
      }
    />
  );
}

/**
 * Without a size, a wide logo shrinks inside the reserved 48px box and leaves space around it.
 */
export function Wide() {
  return (
    <Example
      logoElement={
        <ApplicationLogo
          src={logotype}
          alt='Clerk'
          href='https://example.com'
        />
      }
    />
  );
}

/**
 * With the logo's size, the box matches the logo before the image loads: no gap and no layout shift.
 */
export function WideWithSize() {
  return (
    <Example
      logoElement={
        <ApplicationLogo
          src={logotype}
          alt='Clerk'
          href='https://example.com'
          size={{ width: 441, height: 128 }}
        />
      }
    />
  );
}

/**
 * Without a home URL, the logo is a plain image.
 */
export function WithoutLink() {
  return (
    <Example
      logoElement={
        <ApplicationLogo
          src={symbol}
          alt='Clerk'
        />
      }
    />
  );
}

/**
 * An image that fails to load removes the logo, so the card shows no broken image.
 */
export function Broken() {
  return (
    <Example
      logoElement={
        <ApplicationLogo
          src='https://img.clerk.com/does-not-exist.png'
          alt='Clerk'
        />
      }
    />
  );
}
