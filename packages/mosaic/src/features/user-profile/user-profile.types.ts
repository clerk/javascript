import type { ReactNode } from 'react';

import { FormSubmitError } from '../../components/form';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { APIKeysPageProps } from '../api-keys/api-keys.types';
import type { UserProfileConnectedAccountsSectionProps } from './user-profile-connected-accounts-section/user-profile-connected-accounts-section.types';

/** Plain data, so nothing downstream of the model imports a Clerk error. */
export interface UserProfileFormError<TField extends string = string> {
  /** Rendered in the dialog's negative banner. */
  message?: string;
  /** Rendered under the named control, which is also marked invalid. */
  fields?: Partial<Record<TField, string>>;
}

/** What a save rejects with when the failure names a control; a plain `Error` shows only the banner. */
export class UserProfileSaveError<TField extends string = string> extends FormSubmitError<Record<TField, unknown>> {
  constructor(message: string, fields?: Partial<Record<TField, string>>) {
    super({ message, fields });
    this.name = 'UserProfileSaveError';
  }
}

/** A page the UserProfile brings itself, named by the id its navigation knows it as. */
export type UserProfilePageId = 'account' | 'security' | 'billing' | 'apiKeys';

/** The built-in pages an instance shows: `account` always, the rest as the environment allows. */
export interface UserProfilePages {
  account: ReactNode;
  security?: ReactNode;
  billing?: ReactNode;
  apiKeys?: ReactNode;
}

/** A page of your own inside the profile, reached from its navigation. */
export interface CustomProfilePage {
  /** Names the page in the profile's navigation. */
  label: string;
  /**
   * The page's id and URL segment, such as `'usage'`. Write it as plain text without leading or
   * trailing slashes. The profile leaves out a page with an invalid or duplicate path and logs a console warning.
   */
  path: string;
  /** Shown beside `label` in the navigation. */
  icon?: ReactNode;
  /** The page's content. The profile shows `label` as the page's heading above it, so don't add your own. */
  content: ReactNode;
}

export interface UserProfileApiKeysPanelProps extends Omit<APIKeysPageProps, 'hide'> {
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in, or if user API keys are turned off for your app. */
  fallback?: ReactNode;
}

export interface UserProfileProfilePanelProps {
  /**
   * The sections to render, in order, in place of the default ones: profile, email addresses, phone
   * numbers, connected accounts, enterprise accounts, Web3 wallets and the danger zone.
   */
  children?: ReactNode;
}

export interface UserProfileSecurityPanelProps {
  /**
   * The sections to render, in order, in place of the default ones: password, passkeys, two-step
   * verification and active devices.
   */
  children?: ReactNode;
}

export interface UserProfileProps extends Pick<UserProfileConnectedAccountsSectionProps, 'additionalOAuthScopes'> {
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
  /**
   * The path of the page the profile is on, such as `/user`. Its pages are added after it, as in
   * `/user/security`, so this tells Clerk which part of the URL is yours and which part is the profile's
   * page. Required with path routing. The other routing modes don't use it.
   */
  path?: string;
  /**
   * Where the profile keeps the page that is open. `virtual` keeps it in memory, so the URL doesn't
   * change. `path` puts it in the URL's pathname under `path`, `hash` in the URL's hash, as in
   * `#/security`, and `query` in a query param, as in `?route=/security`.
   *
   * @default 'virtual'
   */
  routing?: RoutingMode;
  /**
   * A name that tells this component apart from others on the page. You only need it when the page also
   * has another Clerk component with its own pages or steps, such as `<OrganizationProfile />` or
   * `<SignUp />`. Only one of them can be without a key, and no two can share one.
   *
   * The same goes for virtual routing. The URL doesn't show the open page there, but some actions leave
   * your app and come back, such as connecting a social account. The key makes sure the user comes back
   * to the right component.
   *
   * In hash and query routing, the open page is stored under the key, as in `#user=/security` or
   * `?user=/security`. Path routing doesn't use it.
   */
  routingKey?: string;
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in.
   */
  fallback?: ReactNode;
  /**
   * Options for the API keys page, which shows only when user API keys are turned on for your app.
   * `hide` removes the page, `perPage` sets how many keys each page of the table lists, and
   * `showDescription` adds an optional description field to the create form.
   */
  apiKeysProps?: APIKeysPageProps;
}
