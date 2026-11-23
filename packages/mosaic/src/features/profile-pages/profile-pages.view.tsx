import type { ReactNode } from 'react';
import React from 'react';

import type { ProfileRootProps } from '../../components/profile';
import { Profile } from '../../components/profile';

type ProfilePageLayout = {
  subPage?: string | null;
  onSubPageChange?: (subPage: string | null) => void;
  contentFooter?: ReactNode;
};
export type RenderProfilePage = (panel: ReactNode, layout?: ProfilePageLayout) => React.ReactElement;

export type ProfilePageContent = ReactNode | ((render: RenderProfilePage) => React.ReactElement);

/** One destination in a profile's navigation, with the page it opens. */
export interface ProfilePage {
  id: string;
  label: string;
  icon: ReactNode;
  content: ProfilePageContent;
}

/** A run of pages in the navigation. A labelled group is set apart under its label. */
export interface ProfilePageGroup {
  label?: string;
  pages: readonly ProfilePage[];
}

export interface ProfilePagesViewProps extends Omit<ProfileRootProps, 'children' | 'value' | 'onValueChange'> {
  /** Names the surface, and the dialog it opens in. */
  label: string;
  contentFooter?: ReactNode;
  /** The navigation, in order. A group without a label lists its pages without a heading. */
  groups: readonly ProfilePageGroup[];
  /** The open page's id. One the navigation does not list opens the first page instead. */
  activePage: string;
  /** Called with a page's id when the user picks it from the navigation. */
  onPageChange: (page: string) => void;
}

/** A `Profile` built from groups of pages: their navigation, and the active page beside it. */
export const ProfilePagesView = React.forwardRef<HTMLDivElement, ProfilePagesViewProps>(function ProfilePagesView(
  { label, groups, activePage, onPageChange, contentFooter, ...rest },
  ref,
) {
  const pages = groups.flatMap(group => group.pages);
  const activeEntry = pages.find(page => page.id === activePage) ?? pages[0];

  const renderPage: RenderProfilePage = (panel, layout = {}) => (
    <Profile.Content footer={layout.contentFooter ?? contentFooter}>
      {pages.map(page => {
        const isActive = page === activeEntry;
        const content = typeof page.content === 'function' ? (isActive ? panel : null) : page.content;
        if (isActive && layout.subPage !== undefined && layout.onSubPageChange !== undefined) {
          return (
            <Profile.ContentPanel
              key={page.id}
              value={page.id}
              label={page.label}
              subPage={layout.subPage}
              onSubPageChange={layout.onSubPageChange}
            >
              {content}
            </Profile.ContentPanel>
          );
        }
        return (
          <Profile.ContentPanel
            key={page.id}
            value={page.id}
          >
            {content}
          </Profile.ContentPanel>
        );
      })}
    </Profile.Content>
  );

  return (
    <Profile.Root
      ref={ref}
      value={activeEntry?.id ?? activePage}
      onValueChange={onPageChange}
      {...rest}
    >
      <Profile.Title>{label}</Profile.Title>
      <Profile.Nav>
        {groups.map((group, index) =>
          group.label === undefined ? (
            <NavItems
              key={index}
              pages={group.pages}
            />
          ) : (
            <Profile.NavGroup
              key={index}
              label={group.label}
            >
              <NavItems pages={group.pages} />
            </Profile.NavGroup>
          ),
        )}
      </Profile.Nav>
      {typeof activeEntry?.content === 'function' ? activeEntry.content(renderPage) : renderPage(activeEntry?.content)}
    </Profile.Root>
  );
});

function NavItems({ pages }: { pages: readonly ProfilePage[] }) {
  return pages.map(page => (
    <Profile.NavItem
      key={page.id}
      value={page.id}
      icon={page.icon}
    >
      {page.label}
    </Profile.NavItem>
  ));
}
