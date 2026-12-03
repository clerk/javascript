import { describe, expect, it } from 'vitest';

import { applicationLogo } from '../application-logo.utils';

const displayConfig = { logoImageUrl: 'https://img.clerk.com/logo.png', applicationName: 'Acme', homeUrl: '' };

describe('applicationLogo', () => {
  it('returns nothing when the instance has no logo', () => {
    expect(applicationLogo({ ...displayConfig, logoImageUrl: '' })).toBeUndefined();
  });

  it('names the logo after the application', () => {
    expect(applicationLogo(displayConfig)).toEqual({ src: 'https://img.clerk.com/logo.png', alt: 'Acme' });
  });

  it('links the logo to the home URL when one is set', () => {
    expect(applicationLogo({ ...displayConfig, homeUrl: 'https://acme.com' })).toEqual({
      src: 'https://img.clerk.com/logo.png',
      alt: 'Acme',
      href: 'https://acme.com',
    });
  });

  it('passes on the logo size from the API', () => {
    expect(applicationLogo({ ...displayConfig, logoImageWidth: 441, logoImageHeight: 128 })).toEqual({
      src: 'https://img.clerk.com/logo.png',
      alt: 'Acme',
      width: 441,
      height: 128,
    });
  });

  it.each([
    { logoImageWidth: null, logoImageHeight: null },
    { logoImageWidth: null, logoImageHeight: 128 },
    { logoImageWidth: 441, logoImageHeight: null },
    { logoImageWidth: 0, logoImageHeight: 128 },
  ])('leaves the size out for width $logoImageWidth and height $logoImageHeight', size => {
    expect(applicationLogo({ ...displayConfig, ...size })).toEqual({
      src: 'https://img.clerk.com/logo.png',
      alt: 'Acme',
    });
  });
});
