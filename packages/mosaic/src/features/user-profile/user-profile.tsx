'use client';

import type { ReactNode } from 'react';

import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { APIKeysPageProps } from '../api-keys/api-keys-table';
import { Profile } from '../profile/profile';
import type { UserProfileOptions } from './user-profile.provider';
import type { UserProfileViewProps } from './user-profile.view';

/**
 * Everything `<UserProfile />` takes: your own pages and their order, where the open page is kept, the API keys
 * page's options, the OAuth scopes it asks for, and what shows while Clerk loads.
 */
export interface UserProfileProps
  extends Pick<UserProfileViewProps, 'customPages' | 'pageOrder'>, Pick<UserProfileOptions, 'additionalOAuthScopes'> {
  /**
   * Where the profile's pages live. With `routing='path'` it is the URL path the pages are nested
   * under, such as `/user` for `/user/security`. With `query` or `hash` it names the param that holds
   * the page. Two profiles on one page need different values.
   *
   * @default '/user'
   */
  path?: string;
  /**
   * Where the profile keeps the page that is open. `virtual` keeps it in memory, so the URL does
   * not change. `path` puts it in the URL's pathname, `query` and `hash` in a param of the
   * query string or the hash.
   *
   * @default 'virtual'
   */
  routing?: RoutingMode;
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in.
   */
  fallback?: ReactNode;
  /**
   * Options for the API keys page, which appears only when user API keys are turned on for your app.
   * `hide` removes the page, `perPage` sets how many keys each page of the table lists, and
   * `showDescription` adds an optional description field to the create form.
   */
  apiKeysProps?: APIKeysPageProps;
}

/**
 * The signed-in user's profile: Account, Security, and API keys when the instance enables them,
 * with your own pages alongside. It is `<Profile mode='user' />`, so it never lists the active
 * organization's pages. It reads the user from Clerk, so it takes no data. It renders
 * `fallback` until Clerk answers, and nothing at all when nobody is signed in.
 *
 * @example
 * ```tsx
 * <UserProfile />
 * ```
 *
 * @example
 * `fallback` holds the space while Clerk is still answering. Nothing stands in once the answer is
 * that nobody is signed in.
 * ```tsx
 * <UserProfile fallback={<ProfileSkeleton />} />
 * ```
 *
 * @example
 * `customPages` adds your own pages; `pageOrder` places them among the built-in ones.
 * ```tsx
 * <UserProfile
 *   customPages={[{ path: 'usage', label: 'Usage', icon: <ChartIcon />, content: <UsagePage /> }]}
 *   pageOrder={['account', 'usage', 'security']}
 * />
 * ```
 *
 * @example
 * `additionalOAuthScopes` asks for more access from a provider. A connected account missing any of
 * the scopes offers Reconnect to grant them.
 * ```tsx
 * <UserProfile additionalOAuthScopes={{ google: ['https://www.googleapis.com/auth/calendar.readonly'] }} />
 * ```
 */
export function UserProfile(props: UserProfileProps): ReactNode {
  return (
    <Profile
      {...props}
      mode='user'
    />
  );
}
