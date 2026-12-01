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

const logo = (width: number, height: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${height}" height="${height}" rx="${height / 4}" fill="#6c47ff"/>${
      width > height
        ? `<text x="${height * 1.2}" y="${height * 0.72}" font-family="system-ui, sans-serif" font-size="${height * 0.7}" font-weight="700" fill="#131316">Acme</text>`
        : ''
    }</svg>`,
  )}`;

function Example({ logoElement }: { logoElement: React.ReactNode }) {
  return (
    <Card.Root>
      {logoElement}
      <Card.Header>
        <Card.Title>Sign in to Acme</Card.Title>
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
          src={logo(200, 200)}
          alt='Acme'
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
          src={logo(600, 100)}
          alt='Acme'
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
          src={logo(600, 100)}
          alt='Acme'
          href='https://example.com'
          size={{ width: 600, height: 100 }}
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
          src={logo(200, 200)}
          alt='Acme'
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
          alt='Acme'
        />
      }
    />
  );
}
