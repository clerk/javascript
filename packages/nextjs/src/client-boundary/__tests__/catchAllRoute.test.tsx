import { cleanup, render } from '@testing-library/react';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import type { NextRouter } from 'next/router';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@clerk/mosaic/ui', () => ({ SignIn: () => null, SignUp: () => null }));

vi.mock('@clerk/react', async importOriginal => ({
  ...(await importOriginal<typeof import('@clerk/react')>()),
  SignIn: () => null,
  SignUp: () => null,
}));

vi.mock('../hooks', () => ({ useSession: () => ({ isLoaded: true, session: null }) }));

import { SignIn as PreviewSignIn, SignUp as PreviewSignUp } from '../previewComponents';
import { SignIn, SignUp } from '../uiComponents';

const CATCH_ALL_ADVICE = 'It is recommended to convert this route to a catch-all route';
const HASH_ADVICE = 'use hash-based routing by setting the "routing" prop to "hash"';

function errorOutsideCatchAllRoute(element: React.ReactElement, pathname: string): string {
  const router = { pathname, asPath: pathname, query: {}, isReady: true } as NextRouter;
  try {
    render(<RouterContext.Provider value={router}>{element}</RouterContext.Provider>);
  } catch (error) {
    return (error as Error).message;
  }
  return '';
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the error on a route that is not a catch-all', () => {
  it.each([
    ['SignIn', <SignIn key='sign-in' />, '/sign-in'],
    ['SignUp', <SignUp key='sign-up' />, '/sign-up'],
  ])('offers hash routing for %s from @clerk/nextjs', (_name, element, pathname) => {
    const message = errorOutsideCatchAllRoute(element, pathname);

    expect(message).toContain(CATCH_ALL_ADVICE);
    expect(message).toContain(HASH_ADVICE);
  });

  it.each([
    [
      'SignIn',
      <PreviewSignIn
        key='sign-in'
        path='/sign-in'
      />,
      '/sign-in',
    ],
    [
      'SignUp',
      <PreviewSignUp
        key='sign-up'
        path='/sign-up'
      />,
      '/sign-up',
    ],
  ])('offers only the catch-all route for %s from @clerk/nextjs/preview', (_name, element, pathname) => {
    const message = errorOutsideCatchAllRoute(element, pathname);

    expect(message).toContain(CATCH_ALL_ADVICE);
    expect(message).not.toContain('hash');
  });
});
