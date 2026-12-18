import { cleanup, render } from '@testing-library/react';
import { PathnameContext, PathParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import React from 'react';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

const { BaseSignIn, BaseSignUp } = vi.hoisted(() => ({
  BaseSignIn: vi.fn((_props: Record<string, unknown>) => null),
  BaseSignUp: vi.fn((_props: Record<string, unknown>) => null),
}));

vi.mock('@clerk/mosaic/ui', () => ({ SignIn: BaseSignIn, SignUp: BaseSignUp }));

vi.mock('../hooks', () => ({ useSession: () => ({ isLoaded: false, session: null }) }));

import type { SignInProps, SignUpProps } from '../previewComponents';
import { SignIn, SignUp } from '../previewComponents';

afterEach(() => {
  cleanup();
  BaseSignIn.mockClear();
  BaseSignUp.mockClear();
  vi.restoreAllMocks();
});

const onAppRoute = (pathname: string, params: Record<string, string | string[]>) =>
  function AppRoute({ children }: { children: React.ReactNode }) {
    return (
      <PathnameContext.Provider value={pathname}>
        <PathParamsContext.Provider value={params}>{children}</PathParamsContext.Provider>
      </PathnameContext.Provider>
    );
  };

describe('SignIn from @clerk/nextjs/preview', () => {
  it('routes by path under the path it is given, whatever route it renders on', () => {
    render(<SignIn path='/login' />, {
      wrapper: onAppRoute('/sign-in/factor-one', { 'sign-in': ['factor-one'] }),
    });

    expect(BaseSignIn.mock.lastCall?.[0]).toMatchObject({ routing: 'path', path: '/login' });
  });

  it.each([{}, { routing: 'path' as const }])('throws without a path in path routing, given %o', props => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        // @ts-expect-error A missing path is a type error. This checks the throw for callers without types.
        <SignIn {...props} />,
        { wrapper: onAppRoute('/sign-in', {}) },
      ),
    ).toThrow('When path-based routing is used, you need to provide the path where the component is mounted on');
    expect(BaseSignIn).not.toHaveBeenCalled();
  });

  it('asks for no path outside path routing', () => {
    render(
      <SignIn
        // @ts-expect-error Virtual routing is a type error. This checks callers without types.
        routing='virtual'
      />,
      { wrapper: onAppRoute('/sign-in', {}) },
    );

    expect(BaseSignIn.mock.lastCall?.[0]).toMatchObject({ routing: 'virtual', path: undefined });
  });

  it('throws the error @clerk/nextjs SignIn throws for a path with hash routing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        <SignIn
          // @ts-expect-error Hash routing is a type error. This checks the throw for callers without types.
          routing='hash'
          path='/login'
        />,
        { wrapper: onAppRoute('/sign-in', {}) },
      ),
    ).toThrow(
      "The `path` prop will only be respected when the Clerk component uses path-based routing. To resolve this error, pass `routing='path'` to the <SignIn/> component",
    );
  });

  it('takes path routing only', () => {
    expectTypeOf({ path: '/sign-in' }).toExtend<SignInProps>();
    expectTypeOf({ routing: 'path', path: '/sign-in' } as const).toExtend<SignInProps>();
    expectTypeOf({}).not.toExtend<SignInProps>();
    expectTypeOf({ routing: 'path' } as const).not.toExtend<SignInProps>();
    expectTypeOf({ routing: 'hash' } as const).not.toExtend<SignInProps>();
    expectTypeOf({ routing: 'virtual' } as const).not.toExtend<SignInProps>();
  });
});

describe('SignUp from @clerk/nextjs/preview', () => {
  it('routes by path under the path it is given, whatever route it renders on', () => {
    render(<SignUp path='/register' />, {
      wrapper: onAppRoute('/sign-up/verify-email-address', { 'sign-up': ['verify-email-address'] }),
    });

    expect(BaseSignUp.mock.lastCall?.[0]).toMatchObject({ routing: 'path', path: '/register' });
  });

  it.each([{}, { routing: 'path' as const }])('throws without a path in path routing, given %o', props => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        // @ts-expect-error A missing path is a type error. This checks the throw for callers without types.
        <SignUp {...props} />,
        { wrapper: onAppRoute('/sign-up', {}) },
      ),
    ).toThrow('When path-based routing is used, you need to provide the path where the component is mounted on');
    expect(BaseSignUp).not.toHaveBeenCalled();
  });

  it('asks for no path outside path routing', () => {
    render(
      <SignUp
        // @ts-expect-error Virtual routing is a type error. This checks callers without types.
        routing='virtual'
      />,
      { wrapper: onAppRoute('/sign-up', {}) },
    );

    expect(BaseSignUp.mock.lastCall?.[0]).toMatchObject({ routing: 'virtual', path: undefined });
  });

  it('throws the error @clerk/nextjs SignUp throws for a path with hash routing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        <SignUp
          // @ts-expect-error Hash routing is a type error. This checks the throw for callers without types.
          routing='hash'
          path='/register'
        />,
        { wrapper: onAppRoute('/sign-up', {}) },
      ),
    ).toThrow(
      "The `path` prop will only be respected when the Clerk component uses path-based routing. To resolve this error, pass `routing='path'` to the <SignUp/> component",
    );
  });

  it.todo('routes by path under a Pages Router route with a dynamic segment, such as /tenants/acme/sign-up');

  it.todo('keeps the basePath in the path it routes under');

  it('takes path routing only', () => {
    expectTypeOf({ path: '/sign-up' }).toExtend<SignUpProps>();
    expectTypeOf({ routing: 'path', path: '/sign-up' } as const).toExtend<SignUpProps>();
    expectTypeOf({}).not.toExtend<SignUpProps>();
    expectTypeOf({ routing: 'path' } as const).not.toExtend<SignUpProps>();
    expectTypeOf({ routing: 'hash' } as const).not.toExtend<SignUpProps>();
    expectTypeOf({ routing: 'virtual' } as const).not.toExtend<SignUpProps>();
  });
});
