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

const hrefsAtCall: string[] = [];
const navigateLikeARouter = (path: string) =>
  vi.fn(() => {
    hrefsAtCall.push(window.location.href);
    window.history.pushState({}, '', path);
  });

describe('<RedirectToSignIn /> and <RedirectToSignUp />', () => {
  beforeEach(() => {
    hrefsAtCall.length = 0;
    window.history.replaceState({}, '', '/protected?tab=1');
  });

  afterEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('redirects to sign-in once, from the page the user asked for, when StrictMode runs the effect twice', () => {
    mockClerk.redirectToSignIn = navigateLikeARouter('/sign-in#/?redirect_url=%2Fprotected');

    render(
      <React.StrictMode>
        <RedirectToSignIn signInFallbackRedirectUrl='/dashboard' />
      </React.StrictMode>,
    );

    expect(mockClerk.redirectToSignIn).toHaveBeenCalledTimes(1);
    expect(mockClerk.redirectToSignIn).toHaveBeenCalledWith({ signInFallbackRedirectUrl: '/dashboard' });
    expect(hrefsAtCall).toEqual(['http://localhost:3000/protected?tab=1']);
  });

  it('passes an explicit redirectUrl through unchanged', () => {
    mockClerk.redirectToSignIn = navigateLikeARouter('/sign-in');

    render(<RedirectToSignIn redirectUrl='/settings' />);

    expect(mockClerk.redirectToSignIn).toHaveBeenCalledWith({ redirectUrl: '/settings' });
  });

  it('redirects to sign-up once, from the page the user asked for, when StrictMode runs the effect twice', () => {
    mockClerk.redirectToSignUp = navigateLikeARouter('/sign-up#/?redirect_url=%2Fprotected');

    render(
      <React.StrictMode>
        <RedirectToSignUp />
      </React.StrictMode>,
    );

    expect(mockClerk.redirectToSignUp).toHaveBeenCalledTimes(1);
    expect(mockClerk.redirectToSignUp).toHaveBeenCalledWith({});
    expect(hrefsAtCall).toEqual(['http://localhost:3000/protected?tab=1']);
  });
});
