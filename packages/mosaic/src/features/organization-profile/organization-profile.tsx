'use client';

import type { ReactNode } from 'react';

import { Profile } from '../profile/profile';
import type { OrganizationProfileProps } from './organization-profile.types';

/**
 * The active Organization's profile, the same as `<Profile mode='organization' />`, with your own pages
 * alongside the built-in ones. It reads the Organization from Clerk, so it takes no data. It renders
 * `fallback` until Clerk loads, and nothing at all when there's no active Organization or nobody is
 * signed in.
 *
 * **General** always shows. **Members** shows when the user can read or manage memberships. **Security**
 * shows when the user can set up the Organization's single sign-on (SSO) or Directory Sync, or when they
 * can manage SSO bypass and the Organization has an enterprise connection. **API keys** shows when your
 * app turns them on and the user can use them.
 *
 * @example
 * ```tsx
 * <OrganizationProfile />
 * ```
 *
 * @example
 * `fallback` holds the space while Clerk loads. Nothing renders once Clerk loads if
 * there's no active Organization.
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
 * `afterLeaveOrganizationUrl` is where the user lands after leaving or deleting the Organization.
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
