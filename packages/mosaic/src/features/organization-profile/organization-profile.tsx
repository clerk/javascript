'use client';

import type { ReactNode } from 'react';

import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { APIKeysPageProps } from '../api-keys/api-keys-table';
import { Profile } from '../profile/profile';
import type { OrganizationProfileOptions } from './organization-profile.provider';
import type { OrganizationProfileViewProps } from './organization-profile.view';

/**
 * Everything `<OrganizationProfile />` takes: your own pages and their order, where the open page is kept, the API
 * keys page's options, and where leaving the organization lands.
 */
export interface OrganizationProfileProps
  extends
    Pick<OrganizationProfileViewProps, 'customPages' | 'pageOrder'>,
    Pick<OrganizationProfileOptions, 'afterLeaveOrganizationUrl'> {
  /**
   * Where the profile's pages live. With `routing='path'` it is the URL path the pages are nested
   * under, such as `/organization` for `/organization/members`. With `query` or `hash` it names the
   * param that holds the page. Two profiles on one page need different values.
   *
   * @default '/organization'
   */
  path?: string;
  /**
   * Where the profile keeps the page that is open. `virtual` keeps it in memory, so the URL does not
   * change. `path` puts it in the URL's pathname, `query` and `hash` in a param of the query string or the hash.
   *
   * @default 'virtual'
   */
  routing?: RoutingMode;
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active
   * organization.
   */
  fallback?: ReactNode;
  /**
   * Options for the API keys page, which appears only when organization API keys are turned on for
   * your app and the user may use them. `hide` removes the page, `perPage` sets how many keys each page
   * of the table lists, and `showDescription` adds an optional description field to the create form.
   */
  apiKeysProps?: APIKeysPageProps;
}

/**
 * The active organization's profile, the same as `<Profile mode='organization' />`: General, Members when the user may read or manage
 * memberships, Security when the user may manage the organization's SSO, and API keys when the instance enables them and the user may use them, with your own
 * pages alongside. It reads the organization from Clerk, so it takes no data. It renders `fallback`
 * until Clerk answers, and nothing at all when there is no active organization or nobody is signed in.
 *
 * @example
 * ```tsx
 * <OrganizationProfile />
 * ```
 *
 * @example
 * `fallback` holds the space while Clerk is still answering. Nothing stands in once the answer is
 * that there is no active organization.
 * ```tsx
 * <OrganizationProfile fallback={<ProfileSkeleton />} />
 * ```
 *
 * @example
 * `customPages` adds your own pages; `pageOrder` places them among the built-in ones.
 * ```tsx
 * <OrganizationProfile
 *   customPages={[{ path: 'audit', label: 'Audit log', icon: <ListIcon />, content: <AuditPage /> }]}
 *   pageOrder={['general', 'members', 'audit']}
 * />
 * ```
 *
 * @example
 * `afterLeaveOrganizationUrl` is where the user lands after leaving or deleting the organization.
 * ```tsx
 * <OrganizationProfile afterLeaveOrganizationUrl='/organizations' />
 * ```
 */
export function OrganizationProfile(props: OrganizationProfileProps): ReactNode {
  return (
    <Profile
      {...props}
      mode='organization'
    />
  );
}
