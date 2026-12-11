'use client';

import type {
  OrganizationProfileProps as MosaicOrganizationProfileProps,
  ProfileProps as MosaicProfileProps,
  SignUpProps as MosaicSignUpProps,
  UserProfileProps as MosaicUserProfileProps,
} from '@clerk/mosaic/ui';
import {
  OrganizationProfile as BaseOrganizationProfile,
  Profile as BaseProfile,
  SignUp as BaseSignUp,
  UserProfile as BaseUserProfile,
} from '@clerk/mosaic/ui';
import React from 'react';

import { useEnforceCorrectRoutingProps } from './hooks/useEnforceRoutingProps';

/**
 * Everything `<SignUp />` takes: where its screens live, what the form starts with, what the new user carries, and
 * where the user goes next.
 */
export interface SignUpProps extends Omit<MosaicSignUpProps, 'routing' | 'path'> {
  /**
   * Where the sign-up keeps the screen that is open. `path` puts it in the URL's pathname, and it is the only mode
   * for now. Path routing supports the App Router without a `basePath`. The Pages Router and a `basePath` aren't
   * supported yet.
   *
   * @default 'path'
   */
  routing?: 'path';
  /**
   * The route the sign-up's screens are nested under, such as `/sign-up` for `/sign-up/verify-email-address`.
   *
   * @default the route `<SignUp />` renders on
   */
  path?: string;
}

/**
 * A card that creates an account: the instance's fields, its social and enterprise connections and wallets, then
 * each verification the sign-up needs, and the session tasks after it. It renders `fallback` until Clerk answers. An
 * invitation or ticket in the URL's `__clerk_ticket` or `__clerk_invitation_token` param starts the sign-up from it.
 *
 * By default each screen goes in the URL under the route `<SignUp />` renders on, so mount it on a catch-all route,
 * inside `<UIProvider>`.
 *
 * The preview has no `SignIn` yet, so keep `<SignIn />` from `@clerk/nextjs`. When a new user picks a social provider
 * on `<SignIn />` or Google One Tap and the instance still needs something from them, such as legal consent or a
 * username, `<SignUp />` opens on the screen that asks for it. While the existing Clerk UI is loaded, a Protect
 * challenge during sign-up shows in its modal.
 *
 * @example
 * ```tsx
 * // app/sign-up/[[...sign-up]]/page.tsx
 * 'use client';
 *
 * import { SignUp, UIProvider } from '@clerk/nextjs/preview';
 *
 * export default function Page() {
 *   return (
 *     <UIProvider>
 *       <SignUp />
 *     </UIProvider>
 *   );
 * }
 * ```
 *
 * @example
 * `forceRedirectUrl` is where a finished sign-up lands, over `redirect_url` in the query. `signInFallbackRedirectUrl`
 * is where it lands when the account already exists and the user signs in instead. `signInUrl` is where the Sign in
 * link goes.
 *
 * ```tsx
 * <SignUp
 *   forceRedirectUrl='/onboarding'
 *   signInFallbackRedirectUrl='/dashboard'
 *   signInUrl='/login'
 * />
 * ```
 *
 * @example
 * `initialValues` fills in the form, and `unsafeMetadata` is saved on the new user.
 *
 * ```tsx
 * <SignUp
 *   initialValues={{ emailAddress: 'jane@example.com' }}
 *   unsafeMetadata={{ referrer: 'newsletter' }}
 *   showOptionalFields
 * />
 * ```
 */
export const SignUp = (props: SignUpProps) => {
  return <BaseSignUp {...useEnforceCorrectRoutingProps('SignUp', props, false)} />;
};

/**
 * Everything `<UserProfile />` takes: where its pages live, your own pages and their order, and what it asks
 * providers and the API keys page for.
 */
export interface UserProfileProps extends Omit<MosaicUserProfileProps, 'routing' | 'path'> {
  /**
   * Where the profile keeps the page that is open. `path` puts it in the URL's pathname, and it is the only mode for
   * now.
   *
   * @default 'path'
   */
  routing?: 'path';
  /**
   * The route the profile's pages are nested under, such as `/user-profile` for `/user-profile/security`.
   *
   * @default the route `<UserProfile />` renders on
   */
  path?: string;
}

/**
 * The signed-in user's profile: Account, Security, and API keys when the instance enables them, with your own pages
 * alongside. It renders `fallback` until Clerk answers, and nothing at all when nobody is signed in.
 *
 * By default each page goes in the URL under the route `<UserProfile />` renders on, so mount it on a catch-all
 * route, inside `<UIProvider>`.
 *
 * @example
 * ```tsx
 * // app/user-profile/[[...user-profile]]/page.tsx
 * 'use client';
 *
 * import { UIProvider, UserProfile } from '@clerk/nextjs/preview';
 *
 * export default function Page() {
 *   return (
 *     <UIProvider>
 *       <UserProfile />
 *     </UIProvider>
 *   );
 * }
 * ```
 */
export const UserProfile = (props: UserProfileProps) => {
  return <BaseUserProfile {...useEnforceCorrectRoutingProps('UserProfile', props)} />;
};

/**
 * Everything `<OrganizationProfile />` takes: where its pages live, your own pages and their order, and where the
 * user lands after leaving the organization.
 */
export interface OrganizationProfileProps extends Omit<MosaicOrganizationProfileProps, 'routing' | 'path'> {
  /**
   * Where the profile keeps the page that is open. `path` puts it in the URL's pathname, and it is the only mode for
   * now.
   *
   * @default 'path'
   */
  routing?: 'path';
  /**
   * The route the profile's pages are nested under, such as `/organization-profile` for
   * `/organization-profile/members`.
   *
   * @default the route `<OrganizationProfile />` renders on
   */
  path?: string;
}

/**
 * The active organization's profile: General, Members when the user may read or manage memberships, and API keys
 * when the instance enables them, with your own pages alongside. It renders `fallback` until Clerk answers, and
 * nothing at all when there is no active organization.
 *
 * By default each page goes in the URL under the route `<OrganizationProfile />` renders on, so mount it on a
 * catch-all route, inside `<UIProvider>`.
 *
 * @example
 * ```tsx
 * // app/organization-profile/[[...organization-profile]]/page.tsx
 * 'use client';
 *
 * import { OrganizationProfile, UIProvider } from '@clerk/nextjs/preview';
 *
 * export default function Page() {
 *   return (
 *     <UIProvider>
 *       <OrganizationProfile />
 *     </UIProvider>
 *   );
 * }
 * ```
 */
export const OrganizationProfile = (props: OrganizationProfileProps) => {
  return <BaseOrganizationProfile {...useEnforceCorrectRoutingProps('OrganizationProfile', props)} />;
};

type WithPathRouting<Props> = Props extends unknown ? Omit<Props, 'routing' | 'path'> & PathRoutingProps : never;

interface PathRoutingProps {
  /**
   * Where the profile keeps the page that is open. `path` puts it in the URL's pathname, and it is the only mode for
   * now.
   *
   * @default 'path'
   */
  routing?: 'path';
  /**
   * The route the profile's pages are nested under, such as `/account` for `/account/security`.
   *
   * @default the route `<Profile />` renders on
   */
  path?: string;
}

/**
 * Everything `<Profile />` takes. Each mode takes its own options: `combined` the account's with the organization's
 * in `organizationProfileProps`, `user` the account's, and `organization` the organization's.
 */
export type ProfileProps = WithPathRouting<MosaicProfileProps>;

/**
 * The signed-in user's profile. `combined` lists the account's pages and then the active organization's, `user` the
 * account's alone, and `organization` the active organization's alone. It renders `fallback` until Clerk answers, and
 * nothing at all when there is nothing to show.
 *
 * By default each page goes in the URL under the route `<Profile />` renders on, so mount it on a catch-all route,
 * inside `<UIProvider>`.
 *
 * @example
 * ```tsx
 * // app/account/[[...account]]/page.tsx
 * 'use client';
 *
 * import { Profile, UIProvider } from '@clerk/nextjs/preview';
 *
 * export default function Page() {
 *   return (
 *     <UIProvider>
 *       <Profile />
 *     </UIProvider>
 *   );
 * }
 * ```
 */
export const Profile = (props: ProfileProps) => {
  return <BaseProfile {...useEnforceCorrectRoutingProps('Profile', props)} />;
};
