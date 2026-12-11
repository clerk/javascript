import { createContext, useContext } from 'react';

import type { OrganizationProfileProps } from '../organization-profile/organization-profile';
import type { OrganizationProfilePageId } from '../organization-profile/organization-profile.types';
import type { ProfileModalOptions } from '../profile/profile.modal.types';
import type { UserProfileProps } from '../user-profile/user-profile';
import type { UserProfileModalOptions } from '../user-profile/user-profile.modal.types';
import type { CustomProfilePage, UserProfilePageId } from '../user-profile/user-profile.types';

export interface MosaicProfile {
  /**
   * When set to `true`, a menu that carries both the account and the organization, such as
   * `<Switcher />`, opens one profile with both groups of pages. When set to `false`, it opens them as
   * separate profiles. A menu that
   * carries only one of them always opens that one's profile. Menus use this only with
   * `experimental.newProfiles` turned on. It also sets the mode of a `<Profile />` without a `mode`:
   * when set to `false`, it shows the account's pages alone.
   *
   * @default true
   */
  combined?: boolean;
  /**
   * Options for the user profile, whichever component opens or mounts it. `routing` and `path`
   * apply when the profile is mounted on a page, they are ignored for the modal version.
   */
  userProfileProps?: ProfileUserProps;
  /**
   * Options for the organization profile, or the organization's pages in a combined profile,
   * whichever component opens or mounts it. `routing` and `path` apply when the profile is mounted
   * on a page, they are ignored for the modal version.
   */
  organizationProfileProps?: ProfileOrganizationProps;
  /**
   * Full URL or path of your own user profile page. Setting it routes there instead of opening the modal.
   */
  userProfileUrl?: string;
  /**
   * Full URL or path of your own organization profile page. Setting it routes there instead of opening the modal.
   */
  organizationProfileUrl?: string;
}

/** What a profile takes beyond the profile component's own props. */
export interface ProfilePages<PageId extends string> {
  /**
   * Your own pages, listed in the navigation after the built-in ones. A page whose `path` is a
   * built-in page's id, such as `'security'`, replaces that page.
   */
  customPages?: CustomProfilePage[];
  /**
   * The order of the navigation, by page: a built-in page's id or a custom page's `path`. Pages you
   * leave out follow the ones you name, in their usual order. The first page is the one the profile
   * opens on.
   */
  pageOrder?: (PageId | (string & {}))[];
}

/** Options for the underlying `<UserProfile />` component. */
export interface ProfileUserProps
  extends
    ProfilePages<UserProfilePageId>,
    Pick<UserProfileProps, 'additionalOAuthScopes' | 'apiKeysProps' | 'path' | 'routing'> {}

/** Options for the underlying `<OrganizationProfile />` component. */
export interface ProfileOrganizationProps
  extends
    ProfilePages<OrganizationProfilePageId>,
    Pick<OrganizationProfileProps, 'afterLeaveOrganizationUrl' | 'apiKeysProps' | 'path' | 'routing'> {}

const MosaicProfileContext = createContext<MosaicProfile>({});

export const MosaicProfileProvider = MosaicProfileContext.Provider;

export function useMosaicProfile(): MosaicProfile {
  return useContext(MosaicProfileContext);
}

/** What the user profile modal opens with, whichever path opens it. */
export function userProfileModalOptions({ userProfileProps }: MosaicProfile): UserProfileModalOptions {
  return { ...userProfileProps };
}

/** What the combined profile modal opens with, whichever path opens it. */
export function profileModalOptions({
  userProfileProps,
  organizationProfileProps,
}: MosaicProfile): ProfileModalOptions {
  return { ...userProfileProps, organizationProfileProps };
}
