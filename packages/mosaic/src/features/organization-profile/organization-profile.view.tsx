import { logger } from '@clerk/shared/logger';
import React from 'react';

import { Icon } from '../../components/icon';
import { Panel } from '../../components/panel';
import { type MosaicMessages, useMessages } from '../../localization';
import type { ProfilePage, ProfilePagesViewProps } from '../profile-pages/profile-pages.view';
import { ProfilePagesView } from '../profile-pages/profile-pages.view';
import { ORGANIZATION_PROFILE_PAGE_ICONS, organizationProfileNavEntries } from './organization-profile.layout';
import type { OrganizationProfilePageId, OrganizationProfilePageListOptions } from './organization-profile.types';

export interface OrganizationProfileViewProps
  extends
    Omit<ProfilePagesViewProps, 'label' | 'groups' | 'activePage' | 'onPageChange'>,
    OrganizationProfilePageListOptions {
  label?: string;
  activePage: OrganizationProfilePageId | (string & {});
  onPageChange: (page: OrganizationProfilePageId | (string & {})) => void;
}

export const OrganizationProfileView = React.forwardRef<HTMLDivElement, OrganizationProfileViewProps>(
  function OrganizationProfileView({ pages, customPages, pageOrder, label, ...rest }, ref) {
    const m = useMessages('organizationProfile');
    const list = organizationProfilePageList({ pages, customPages, pageOrder }, m);
    if (list.length === 0) {
      logger.warnOnce('[Clerk] OrganizationProfile has no pages to show.');
    }

    return (
      <ProfilePagesView
        ref={ref}
        label={label ?? m.label}
        groups={[{ id: 'organization', pages: list }]}
        {...rest}
      />
    );
  },
);

/** The organization's navigation, in order: the built-ins it was given content for, then the consumer's pages. */
export function organizationProfilePageList(
  options: OrganizationProfilePageListOptions,
  m: MosaicMessages['organizationProfile'],
): ProfilePage[] {
  return organizationProfileNavEntries(options).map(entry =>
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
          icon: <Icon glyph={ORGANIZATION_PROFILE_PAGE_ICONS[entry.id]} />,
          search:
            entry.id === 'general'
              ? [
                  { id: 'profile', label: m.profile.sectionTitle },
                  { id: 'danger', label: m.danger.sectionTitle },
                ]
              : undefined,
          content: options.pages[entry.id],
        },
  );
}
