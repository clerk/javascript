import { logger } from '@clerk/shared/logger';
import React from 'react';

import { Icon } from '../../components/icon';
import { Panel } from '../../components/panel';
import { type MosaicMessages, useMessages } from '../../localization';
import type {
  OrganizationProfilePageId,
  OrganizationProfilePageListOptions,
} from '../organization-profile/organization-profile.types';
import { organizationProfilePageList } from '../organization-profile/organization-profile.view';
import type { ProfilePage, ProfilePageGroup, ProfilePagesViewProps } from '../profile-pages/profile-pages.view';
import { ProfilePagesView } from '../profile-pages/profile-pages.view';
import { ORGANIZATION_PAGE_PREFIX, USER_PROFILE_PAGE_ICONS, userProfileNavEntries } from './user-profile.layout';
import type { CustomProfilePage, UserProfilePageId, UserProfilePages } from './user-profile.types';
import type { UserProfileSearchSections, UserProfileSectionId } from './user-profile-search.model';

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
  /** The sections each built-in page shows, for the search to find. */
  searchSections?: UserProfileSearchSections;
  /** Pages of the consumer's own, added to the navigation after the built-ins. */
  customPages?: readonly CustomProfilePage[];
  /**
   * The order the navigation runs in, by id: a built-in page's id, or a custom page's `path`. Ids
   * left out keep their default place behind the ones named.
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
  { pages, searchSections = {}, customPages, pageOrder, organization, label, ...rest },
  ref,
) {
  const m = useMessages('userProfile');
  const organizationMessages = useMessages('organizationProfile');
  const accountPages = userProfilePageList({ pages, customPages, pageOrder }, searchSections, m);
  const groups: ProfilePageGroup[] = organization
    ? [
        { id: 'account', label: m.accountGroup, pages: accountPages },
        {
          id: 'organization',
          label: m.organizationGroup,
          pages: organizationProfilePageList(organization, organizationMessages).map(page => ({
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
  searchSections: UserProfileSearchSections,
  m: MosaicMessages['userProfile'],
): ProfilePage[] {
  const sectionLabels = userProfileSectionLabels(m);
  return userProfileNavEntries({ pages, customPages, pageOrder }).map(entry =>
    entry.custom
      ? {
          id: entry.id,
          label: entry.custom.label,
          icon: entry.custom.icon,
          keywords: entry.custom.keywords,
          search: entry.custom.search,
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
          label: m.pages[entry.id],
          icon: <Icon glyph={USER_PROFILE_PAGE_ICONS[entry.id]} />,
          search: searchSections[entry.id]?.map(id => ({ id, label: sectionLabels[id] })),
          content: pages[entry.id],
        },
  );
}

function userProfileSectionLabels(m: MosaicMessages['userProfile']): Record<UserProfileSectionId, string> {
  return {
    profile: m.profile.title,
    email: m.email.label,
    phone: m.phone.label,
    connectedAccounts: m.connectedAccounts.title,
    enterpriseAccounts: m.enterpriseAccounts.title,
    web3Wallets: m.web3Wallets.title,
    danger: m.danger.sectionTitle,
    password: m.password.label,
    passkeys: m.passkeys.label,
    mfa: m.mfa.label,
    activeDevices: m.activeDevices.title,
  };
}
