import { render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RedirectToSignIn, RedirectToSignUp } from '../controlComponents';

const mockClerk = {
  client: { signedInSessions: [] },
  session: null,
  redirectToSignIn: vi.fn(),
  redirectToSignUp: vi.fn(),
  redirectToAfterSignOut: vi.fn(),
} as any;

vi.mock('../withClerk', () => {
  return {
    withClerk: (Component: any) => (props: any) => {
      return (
        <Component
          {...props}
          clerk={mockClerk}
        />
      );
    },
  };
});

// A router-backed `routerPush` updates the URL synchronously, so the first redirect has already
// moved the page to the sign-in URL by the time StrictMode runs the effect a second time.
const navigateLikeARouter = (path: string) => vi.fn(() => window.history.pushState({}, '', path));

describe('<RedirectToSignIn /> and <RedirectToSignUp />', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/protected?tab=1');
  });

  afterEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('keeps the page the user asked for as the redirect URL when StrictMode runs the effect twice', () => {
    mockClerk.redirectToSignIn = navigateLikeARouter('/sign-in#/?redirect_url=%2Fprotected');

    render(
      <React.StrictMode>
        <RedirectToSignIn signInFallbackRedirectUrl='/dashboard' />
      </React.StrictMode>,
    );

    expect(mockClerk.redirectToSignIn).toHaveBeenCalledTimes(2);
    for (const [options] of mockClerk.redirectToSignIn.mock.calls) {
      expect(options).toEqual({
        signInFallbackRedirectUrl: '/dashboard',
        redirectUrl: 'http://localhost:3000/protected?tab=1',
      });
    }
  });

  it('passes an explicit redirectUrl through unchanged', () => {
    mockClerk.redirectToSignIn = navigateLikeARouter('/sign-in');

    render(<RedirectToSignIn redirectUrl='/settings' />);

    expect(mockClerk.redirectToSignIn).toHaveBeenCalledWith({ redirectUrl: '/settings' });
  });

  it('keeps the page the user asked for when <RedirectToSignUp /> runs twice under StrictMode', () => {
    mockClerk.redirectToSignUp = navigateLikeARouter('/sign-up#/?redirect_url=%2Fprotected');

    render(
      <React.StrictMode>
        <RedirectToSignUp />
      </React.StrictMode>,
    );

    expect(mockClerk.redirectToSignUp).toHaveBeenCalledTimes(2);
    for (const [options] of mockClerk.redirectToSignUp.mock.calls) {
      expect(options).toEqual({ redirectUrl: 'http://localhost:3000/protected?tab=1' });
    }
  });
});
