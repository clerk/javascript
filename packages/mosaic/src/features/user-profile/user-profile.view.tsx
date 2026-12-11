import { logger } from '@clerk/shared/logger';
import React from 'react';

import { Icon } from '../../components/icon';
import { Panel } from '../../components/panel';
import { useMessages } from '../../localization';
import type {
  OrganizationProfilePageId,
  OrganizationProfilePageListOptions,
} from '../organization-profile/organization-profile.types';
import { organizationProfilePageList } from '../organization-profile/organization-profile.view';
import type { ProfilePage, ProfilePageGroup, ProfilePagesViewProps } from '../profile-pages/profile-pages.view';
import { ProfilePagesView } from '../profile-pages/profile-pages.view';
import { ORGANIZATION_PAGE_PREFIX, USER_PROFILE_PAGE_ICONS, userProfileNavEntries } from './user-profile.layout';
import type { CustomProfilePage, UserProfilePageId, UserProfilePages } from './user-profile.types';

export interface UserProfileViewProps extends Omit<
  ProfilePagesViewProps,
  'label' | 'groups' | 'activePage' | 'onPageChange'
> {
  /** Names the surface, and the dialog it opens in. Defaults to the `userProfile.label` message. */
  label?: string;
  /**
   * The open page: a built-in page's id, or a custom page's `path`. An organization page's id is
   * prefixed with `organization/`.
   */
  activePage: UserProfilePageId | `organization/${OrganizationProfilePageId}` | (string & {});
  pages: UserProfilePages;
  /**
   * Your own pages, listed in the navigation after the built-in ones. A page whose `path` is a
   * built-in page's id, such as `'security'`, replaces that page.
   */
  customPages?: readonly CustomProfilePage[];
  /**
   * The order of the navigation, by page: a built-in page's id or a custom page's `path`. Pages you
   * leave out follow the ones you name, in their usual order. The first page is the one the profile
   * opens on.
   */
  pageOrder?: readonly (UserProfilePageId | (string & {}))[];
  /** Adds the organization's pages, in a group of their own. */
  organization?: OrganizationProfilePageListOptions;
  onPageChange: (page: UserProfileViewProps['activePage']) => void;
}

/**
 * The user profile as a `Profile`: the built-in pages the instance has content for, the
 * consumer's own pages after them, in the order asked for, and the organization's pages in a group
 * after those when there is one. An `activePage` the navigation does not list falls back to the
 * first one, so a page turned off by the environment cannot leave the surface blank.
 */
export const UserProfileView = React.forwardRef<HTMLDivElement, UserProfileViewProps>(function UserProfileView(
  { pages, customPages, pageOrder, organization, label, ...rest },
  ref,
) {
  const m = useMessages('userProfile');
  const organizationLabels = useMessages('organizationProfile').pages;
  const accountPages = userProfilePageList({ pages, customPages, pageOrder }, m.pages);
  const groups: ProfilePageGroup[] = organization
    ? [
        { id: 'account', label: m.accountGroup, pages: accountPages },
        {
          id: 'organization',
          label: m.organizationGroup,
          pages: organizationProfilePageList(organization, organizationLabels).map(page => ({
            ...page,
            id: `${ORGANIZATION_PAGE_PREFIX}${page.id}`,
          })),
        },
      ]
    : [{ id: 'account', pages: accountPages }];
  if (accountPages.length === 0) {
    logger.warnOnce('[Clerk] UserProfile has no pages to show.');
  }

  return (
    <ProfilePagesView
      ref={ref}
      label={label ?? m.label}
      groups={groups}
      {...rest}
    />
  );
});

/** The account's navigation, in order: the built-ins it was given content for, then the consumer's pages. */
function userProfilePageList(
  { pages, customPages, pageOrder }: Pick<UserProfileViewProps, 'pages' | 'customPages' | 'pageOrder'>,
  labels: Record<UserProfilePageId, string>,
): ProfilePage[] {
  return userProfileNavEntries({ pages, customPages, pageOrder }).map(entry =>
    entry.custom
      ? {
          id: entry.id,
          label: entry.custom.label,
          icon: entry.custom.icon,
          content: (
            <Panel.Root>
              <Panel.Body>
                <Panel.Title>{entry.custom.label}</Panel.Title>
                {entry.custom.content}
              </Panel.Body>
            </Panel.Root>
          ),
        }
      : {
          id: entry.id,
          label: labels[entry.id],
          icon: <Icon glyph={USER_PROFILE_PAGE_ICONS[entry.id]} />,
          content: pages[entry.id],
        },
  );
}
