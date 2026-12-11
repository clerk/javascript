import { cleanup, render } from '@testing-library/react';
import { PathnameContext, PathParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import React from 'react';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

const { BaseSignUp, BaseUserProfile, BaseOrganizationProfile, BaseProfile } = vi.hoisted(() => ({
  BaseSignUp: vi.fn((_props: Record<string, unknown>) => null),
  BaseProfile: vi.fn((_props: Record<string, unknown>) => null),
  BaseUserProfile: vi.fn((_props: Record<string, unknown>) => null),
  BaseOrganizationProfile: vi.fn((_props: Record<string, unknown>) => null),
}));

vi.mock('@clerk/mosaic/ui', () => ({
  SignUp: BaseSignUp,
  UserProfile: BaseUserProfile,
  OrganizationProfile: BaseOrganizationProfile,
  Profile: BaseProfile,
}));

vi.mock('../hooks', () => ({ useSession: () => ({ isLoaded: false, session: null }) }));

import type { OrganizationProfileProps, ProfileProps, SignUpProps, UserProfileProps } from '../previewComponents';
import { OrganizationProfile, Profile, SignUp, UserProfile } from '../previewComponents';

afterEach(() => {
  cleanup();
  BaseSignUp.mockClear();
  BaseUserProfile.mockClear();
  BaseOrganizationProfile.mockClear();
  BaseProfile.mockClear();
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

describe('SignUp from @clerk/nextjs/preview', () => {
  it('routes by path under the catch-all route it renders on', () => {
    render(<SignUp />, {
      wrapper: onAppRoute('/sign-up/verify-email-address', { 'sign-up': ['verify-email-address'] }),
    });

    expect(BaseSignUp.mock.lastCall?.[0]).toMatchObject({ routing: 'path', path: '/sign-up' });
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
    expectTypeOf({ routing: 'hash' } as const).not.toExtend<SignUpProps>();
    expectTypeOf({ routing: 'virtual' } as const).not.toExtend<SignUpProps>();
  });
});

describe.each([
  { name: 'UserProfile', Component: UserProfile, Base: BaseUserProfile, route: 'user-profile' },
  { name: 'OrganizationProfile', Component: OrganizationProfile, Base: BaseOrganizationProfile, route: 'org' },
  { name: 'Profile', Component: Profile, Base: BaseProfile, route: 'account' },
])('$name from @clerk/nextjs/preview', ({ name, Component, Base, route }) => {
  it('routes by path under the catch-all route it renders on', () => {
    render(<Component />, { wrapper: onAppRoute(`/${route}/security`, { [route]: ['security'] }) });

    expect(Base.mock.lastCall?.[0]).toMatchObject({ routing: 'path', path: `/${route}` });
  });

  it('keeps a path it is given', () => {
    render(<Component path='/settings' />, { wrapper: onAppRoute(`/${route}`, {}) });

    expect(Base.mock.lastCall?.[0]).toMatchObject({ routing: 'path', path: '/settings' });
  });

  it('routes by hash when asked, without a path', () => {
    render(<Component routing='hash' />, { wrapper: onAppRoute(`/${route}`, {}) });

    expect(Base.mock.lastCall?.[0]).toMatchObject({ routing: 'hash', path: undefined });
  });

  it(`throws the error @clerk/nextjs ${name} throws for a path with hash routing`, () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() =>
      render(
        // @ts-expect-error A path with hash routing is a type error. This checks the throw for callers without types.
        <Component
          routing='hash'
          path='/settings'
        />,
        { wrapper: onAppRoute(`/${route}`, {}) },
      ),
    ).toThrow(
      `The \`path\` prop will only be respected when the Clerk component uses path-based routing. To resolve this error, pass \`routing='path'\` to the <${name}/> component`,
    );
  });
});

describe('Profile from @clerk/nextjs/preview', () => {
  it('passes the mode through with path routing', () => {
    render(<Profile mode='organization' />, { wrapper: onAppRoute('/account/members', { account: ['members'] }) });

    expect(BaseProfile.mock.lastCall?.[0]).toMatchObject({ mode: 'organization', routing: 'path', path: '/account' });
  });

  it('takes the routing @clerk/nextjs UserProfile takes, in every mode', () => {
    expectTypeOf({ path: '/account' }).toExtend<ProfileProps>();
    expectTypeOf({ mode: 'user', routing: 'hash' } as const).toExtend<ProfileProps>();
    expectTypeOf({ mode: 'organization', afterLeaveOrganizationUrl: '/' } as const).toExtend<ProfileProps>();
    expectTypeOf({ routing: 'virtual' } as const).not.toExtend<ProfileProps>();
    expectTypeOf({ mode: 'user', routing: 'hash', path: '/account' } as const).not.toExtend<ProfileProps>();
    expectTypeOf({ mode: 'organization', routing: 'query' } as const).not.toExtend<ProfileProps>();
  });
});

describe('UserProfile and OrganizationProfile props', () => {
  it('take the routing @clerk/nextjs UserProfile and OrganizationProfile take', () => {
    expectTypeOf({ path: '/user' }).toExtend<UserProfileProps>();
    expectTypeOf({ routing: 'path', path: '/user' } as const).toExtend<UserProfileProps>();
    expectTypeOf({ routing: 'hash' } as const).toExtend<UserProfileProps>();
    expectTypeOf({ routing: 'hash', path: '/user' } as const).not.toExtend<UserProfileProps>();
    expectTypeOf({ routing: 'virtual' } as const).not.toExtend<UserProfileProps>();
    expectTypeOf({ path: '/org' }).toExtend<OrganizationProfileProps>();
    expectTypeOf({ routing: 'hash' } as const).toExtend<OrganizationProfileProps>();
    expectTypeOf({ routing: 'virtual' } as const).not.toExtend<OrganizationProfileProps>();
    expectTypeOf({ routing: 'query' } as const).not.toExtend<OrganizationProfileProps>();
  });
});
