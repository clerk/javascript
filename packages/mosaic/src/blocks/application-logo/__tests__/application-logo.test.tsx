import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ApplicationLogo } from '../application-logo';

describe('ApplicationLogo', () => {
  it('renders the logo as an image named after the application', () => {
    render(
      <ApplicationLogo
        src='https://img.clerk.com/logo.png'
        alt='Acme'
      />,
    );
    const image = screen.getByRole('img', { name: 'Acme' });
    expect(image).toHaveAttribute('src', 'https://img.clerk.com/logo.png');
    expect(image).toHaveClass('cl-application-logo');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('links the logo to the home URL', () => {
    render(
      <ApplicationLogo
        src='https://img.clerk.com/logo.png'
        alt='Acme'
        href='https://acme.com'
      />,
    );
    const link = screen.getByRole('link', { name: 'Acme' });
    expect(link).toHaveAttribute('href', 'https://acme.com');
    expect(link).toHaveClass('cl-application-logo-link');
  });
});
