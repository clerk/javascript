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
});
