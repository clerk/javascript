import { ApplicationLogo, applicationLogo } from '@clerk/mosaic/blocks/application-logo';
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
const veryWide = placeholder(1000, 100);
const tall = placeholder(100, 200);
const short = placeholder(120, 30);
const small = placeholder(24, 24);

function placeholder(width: number, height: number) {
  const label =
    height >= 30 && width >= 60
      ? `<text x='50%' y='50%' dominant-baseline='central' text-anchor='middle' font-family='system-ui' font-size='${Math.min(height, width / 4) * 0.4}' fill='white'>${width}×${height}</text>`
      : '';
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}'><rect width='${width}' height='${height}' rx='${Math.min(width, height) / 8}' fill='#6c47ff'/>${label}</svg>`,
  )}`;
}

const displayConfig = {
  applicationName: 'Clerk',
  homeUrl: 'https://example.com',
  logoImageUrl: symbol,
  logoImageWidth: 128,
  logoImageHeight: 128,
};

function Example({ environment }: { environment: { displayConfig: Parameters<typeof applicationLogo>[0] } }) {
  const logo = applicationLogo(environment.displayConfig);
  return (
    <Card.Root>
      {logo ? <ApplicationLogo {...logo} /> : null}
      <Card.Header>
        <Card.Title>Sign in to Clerk</Card.Title>
        <Card.Description>Welcome back! Please sign in to continue</Card.Description>
      </Card.Header>
    </Card.Root>
  );
}

/**
 * A square logo with its size, linked to the application's home URL.
 */
export function Default() {
  return <Example environment={{ displayConfig }} />;
}

/**
 * Without a home URL, the logo is a plain image.
 */
export function WithoutLink() {
  return <Example environment={{ displayConfig: { ...displayConfig, homeUrl: '' } }} />;
}

/**
 * A square logo is 40px tall.
 */
export function Square() {
  return (
    <Example
      environment={{
        displayConfig: { ...displayConfig, logoImageUrl: symbol, logoImageWidth: 128, logoImageHeight: 128 },
      }}
    />
  );
}

/**
 * A wide logo is 40px tall, as wide as its shape needs.
 */
export function Wide() {
  return (
    <Example
      environment={{
        displayConfig: { ...displayConfig, logoImageUrl: logotype, logoImageWidth: 441, logoImageHeight: 128 },
      }}
    />
  );
}

/**
 * A very wide logo is capped at 160px wide and is shorter than 40px.
 */
export function VeryWide() {
  return (
    <Example
      environment={{
        displayConfig: { ...displayConfig, logoImageUrl: veryWide, logoImageWidth: 1000, logoImageHeight: 100 },
      }}
    />
  );
}

/**
 * A tall logo is 40px tall and narrower than it.
 */
export function Tall() {
  return (
    <Example
      environment={{
        displayConfig: { ...displayConfig, logoImageUrl: tall, logoImageWidth: 100, logoImageHeight: 200 },
      }}
    />
  );
}

/**
 * A logo smaller than the caps keeps its own size.
 */
export function Short() {
  return (
    <Example
      environment={{
        displayConfig: { ...displayConfig, logoImageUrl: short, logoImageWidth: 120, logoImageHeight: 30 },
      }}
    />
  );
}

/**
 * A small logo keeps its own size.
 */
export function Small() {
  return (
    <Example
      environment={{
        displayConfig: { ...displayConfig, logoImageUrl: small, logoImageWidth: 24, logoImageHeight: 24 },
      }}
    />
  );
}

/**
 * When the API doesn't know the logo's size, the box is set once the image loads, which can move the content below it.
 */
export function UnknownSize() {
  return (
    <Example
      environment={{
        displayConfig: { ...displayConfig, logoImageUrl: logotype, logoImageWidth: null, logoImageHeight: null },
      }}
    />
  );
}
