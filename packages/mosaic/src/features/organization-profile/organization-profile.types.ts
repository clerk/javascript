import type { ReactNode } from 'react';

export type OrganizationProfilePageId = 'general' | 'members' | 'security' | 'billing' | 'apiKeys';

export interface OrganizationProfilePages {
  general: ReactNode;
  members?: ReactNode;
  security?: ReactNode;
  billing?: ReactNode;
  apiKeys?: ReactNode;
}

/** A page of your own inside the organization profile, reached from its navigation. */
export interface CustomOrganizationProfilePage {
  /** Names the page in the profile's navigation. */
  label: string;
  /**
   * The page's id and URL segment, such as `'audit'`. Write it as plain text without leading or
   * trailing slashes. A page with an invalid or duplicate path is left out, with a console warning.
   */
  path: string;
  /** Not supported: a custom page can't be a link. */
  href?: never;
  /** Shown beside `label` in the navigation. */
  icon?: ReactNode;
  /** The page's content. The profile shows `label` as the page's heading above it, so don't add your own. */
  content: ReactNode;
}

/** What the organization's navigation is built from. */
export interface OrganizationProfilePageListOptions {
  /** The built-in pages. One left undefined is left out of the navigation. */
  pages: OrganizationProfilePages;
  /**
   * Your own pages, listed in the navigation after the built-in ones. A page whose `path` is a
   * built-in page's id, such as `'members'`, replaces that page.
   */
  customPages?: readonly CustomOrganizationProfilePage[];
  /**
   * The order of the navigation, by page: a built-in page's id or a custom page's `path`. Pages you
   * leave out follow the ones you name, in their usual order. The first page is the one the profile
   * opens on.
   */
  pageOrder?: readonly (OrganizationProfilePageId | (string & {}))[];
}
