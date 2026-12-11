import type { ReactNode } from 'react';

import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { APIKeysPageProps } from '../api-keys/api-keys.types';
import type { OrganizationProfileDangerSectionProps } from './organization-profile-danger-section/organization-profile-danger-section.types';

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
export interface OrganizationProfilePageListOptions extends Pick<
  OrganizationProfileProps,
  'customPages' | 'pageOrder'
> {
  /** The built-in pages. One left undefined is left out of the navigation. */
  pages: OrganizationProfilePages;
}

/** Everything `<OrganizationProfileAPIKeysPanel />` takes. */
export interface OrganizationProfileApiKeysPanelProps extends Omit<APIKeysPageProps, 'hide'> {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active organization, that organization API keys are turned off for your app, or that the user may neither read nor manage the organization's keys. */
  fallback?: ReactNode;
}

/** Everything `<OrganizationProfileGeneralPanel />` takes. */
export interface OrganizationProfileGeneralPanelProps {
  /**
   * The sections to render, in order, in place of the default ones: the organization's profile and
   * the danger zone.
   */
  children?: ReactNode;
}

/**
 * Everything `<OrganizationProfile />` takes: your own pages and their order, where the open page is kept, the API
 * keys page's options, and where leaving the organization lands.
 */
export interface OrganizationProfileProps extends Pick<
  OrganizationProfileDangerSectionProps,
  'afterLeaveOrganizationUrl'
> {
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
