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

/** A page of your own inside the Organization profile, reached from its navigation. */
export interface CustomOrganizationProfilePage {
  /** Names the page in the profile's navigation. */
  label: string;
  /**
   * The page's id and URL segment, such as `'audit'`. Write it as plain text without leading or
   * trailing slashes. The profile leaves out a page with an invalid or duplicate path and logs a console warning.
   */
  path: string;
  /** Not supported: a custom page can't be a link. */
  href?: never;
  /** Shown beside `label` in the navigation. */
  icon?: ReactNode;
  /** The page's content. The profile shows `label` as the page's heading above it, so don't add your own. */
  content: ReactNode;
}

/** What the Organization's navigation is built from. */
export interface OrganizationProfilePageListOptions extends Pick<
  OrganizationProfileProps,
  'customPages' | 'pageOrder'
> {
  /** The built-in pages. One left undefined is left out of the navigation. */
  pages: OrganizationProfilePages;
}

export interface OrganizationProfileApiKeysPanelProps extends Omit<APIKeysPageProps, 'hide'> {
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if there's no active Organization, if Organization API keys are turned off for your app, or if the user can't read or manage the Organization's keys. */
  fallback?: ReactNode;
}

export interface OrganizationProfileGeneralPanelProps {
  /**
   * The sections to render, in order, in place of the default ones: the Organization's profile and
   * the danger zone.
   */
  children?: ReactNode;
}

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
   * The path of the page the profile is on, such as `/organization`. Its pages are added after it, as in
   * `/organization/members`, so this tells Clerk which part of the URL is yours and which part is the
   * profile's page. Required with path routing. The other routing modes don't use it.
   */
  path?: string;
  /**
   * Where the profile keeps the page that is open. `virtual` keeps it in memory, so the URL doesn't
   * change. `path` puts it in the URL's pathname under `path`, `hash` in the URL's hash, as in
   * `#/members`, and `query` in a query param, as in `?route=/members`.
   *
   * @default 'virtual'
   */
  routing?: RoutingMode;
  /**
   * A name that tells this component apart from others on the page. You only need it when the page also
   * has another Clerk component with its own pages or steps, such as `<UserProfile />` or `<SignUp />`.
   * Only one of them can be without a key, and no two can share one.
   *
   * The same goes for virtual routing. The URL doesn't show the open page there, but a link can still
   * open one, as in `#organization=/members`. The key makes sure it opens in the right component.
   *
   * In hash and query routing, the open page is stored under the key, as in `#organization=/members` or
   * `?organization=/members`. Path routing doesn't use it.
   */
  routingKey?: string;
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk loads if there's no active
   * Organization.
   */
  fallback?: ReactNode;
  /**
   * Options for the API keys page, which shows only when Organization API keys are turned on for
   * your app and the user can use them. `hide` removes the page, `perPage` sets how many keys each page
   * of the table lists, and `showDescription` adds an optional description field to the create form.
   */
  apiKeysProps?: APIKeysPageProps;
}
