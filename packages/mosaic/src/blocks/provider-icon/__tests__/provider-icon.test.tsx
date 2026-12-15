import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ProviderIcon } from '../provider-icon';

const github = { id: 'oauth_github', name: 'GitHub', iconUrl: 'https://img.clerk.com/static/github.svg' };

describe('ProviderIcon', () => {
  it('draws a monochrome logo as a mask, not an image', () => {
    const { container } = render(
      <ProviderIcon
        {...github}
        monochromeIcon
      />,
    );
    const icon = container.firstElementChild as HTMLElement;

    expect(container.querySelector('img')).toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon.outerHTML).toContain(github.iconUrl);
  });

  it('draws any other logo as a decorative image', () => {
    const { container } = render(<ProviderIcon {...github} />);

    expect(container.querySelector('img')).toHaveAttribute('src', github.iconUrl);
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
  });

  it('shows the first letter of the name without a logo', () => {
    const { container } = render(<ProviderIcon name=' acme' />);

    expect(container.firstElementChild).toHaveTextContent(/^A$/);
  });

  it.each([
    ['oauth_github', 'github'],
    ['saml_okta', 'okta'],
    ['okx_wallet', 'okx-wallet'],
  ])('marks %s as data-provider %s', (id, provider) => {
    const { container } = render(
      <ProviderIcon
        {...github}
        id={id}
      />,
    );

    expect(container.querySelector('.cl-provider-icon')).toHaveAttribute('data-provider', provider);
  });
});
