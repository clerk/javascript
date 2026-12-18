import { render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ClerkProvider } from '../ReactRouterClerkProvider';

const mockClerkProvider = vi.fn((props: any) => <div>{props.children}</div>);

vi.mock('@clerk/react/internal', () => ({
  InternalClerkProvider: (props: any) => mockClerkProvider(props),
}));

vi.mock('@clerk/react', () => ({}));

vi.mock('react-router', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/' }),
}));

const clerkState = { __type: 'clerkState', __internal_clerk_state: { __publishableKey: 'pk_test_from_loader' } };

describe('ClerkProvider root loader data requirement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    delete (window as any).__reactRouterContext;
    vi.restoreAllMocks();
  });

  it('throws on a server-rendered page without root loader data', () => {
    window.__reactRouterContext = { ssr: true, isSpaMode: false };

    expect(() => render(<ClerkProvider publishableKey='pk_test_prop'>child</ClerkProvider>)).toThrow(
      /Looks like you didn't pass the root loader data/,
    );
  });

  it('renders a pre-rendered page of an `ssr: false` app without root loader data', () => {
    window.__reactRouterContext = { ssr: false, isSpaMode: false };

    const { getByText } = render(<ClerkProvider publishableKey='pk_test_prop'>child</ClerkProvider>);

    expect(getByText('child')).toBeTruthy();
    expect(mockClerkProvider.mock.calls[0][0].publishableKey).toBe('pk_test_prop');
    expect(mockClerkProvider.mock.calls[0][0].initialState).toBe(undefined);
  });

  it('asks for a publishable key on a pre-rendered page of an `ssr: false` app without root loader data', () => {
    window.__reactRouterContext = { ssr: false, isSpaMode: false };

    expect(() => render(<ClerkProvider>child</ClerkProvider>)).toThrow(
      /React Router SPA Mode without providing a Publishable Key/,
    );
  });

  it('uses root loader data on a pre-rendered page of an `ssr: false` app when it is passed', () => {
    window.__reactRouterContext = { ssr: false, isSpaMode: false };

    render(<ClerkProvider loaderData={{ clerkState }}>child</ClerkProvider>);

    expect(mockClerkProvider.mock.calls[0][0].publishableKey).toBe('pk_test_from_loader');
  });

  it('throws on a pre-rendered page of an `ssr: false` app when the loader data is not a clerk state', () => {
    window.__reactRouterContext = { ssr: false, isSpaMode: false };

    expect(() =>
      render(<ClerkProvider loaderData={{ clerkState: { something: 'else' } }}>child</ClerkProvider>),
    ).toThrow(/You're trying to pass an invalid object/);
  });
});
