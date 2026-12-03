import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AuthProviderIcon } from '../auth-provider-icon';

const github = { id: 'oauth_github', name: 'GitHub', iconUrl: 'https://img.clerk.com/static/github.svg' };

describe('AuthProviderIcon', () => {
  it('draws a monochrome logo as a mask, not an image', () => {
    const { container } = render(<AuthProviderIcon provider={{ ...github, monochromeIcon: true }} />);
    const icon = container.firstElementChild as HTMLElement;

    expect(container.querySelector('img')).toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon.outerHTML).toContain('https://img.clerk.com/static/github.svg');
  });

  it('draws any other logo as a decorative image', () => {
    const { container } = render(<AuthProviderIcon provider={github} />);

    expect(container.querySelector('img')).toHaveAttribute('src', github.iconUrl);
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
  });
});
