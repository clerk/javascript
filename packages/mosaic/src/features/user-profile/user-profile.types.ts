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
   * trailing slashes. A page with an invalid or duplicate path is left out, with a console warning.
   */
  path: string;
  /** Shown beside `label` in the navigation. */
  icon?: ReactNode;
  /** The page's content. The profile shows `label` as the page's heading above it, so don't add your own. */
  content: ReactNode;
}

/** Everything `<UserProfileAPIKeysPanel />` takes. */
export interface UserProfileApiKeysPanelProps extends Omit<APIKeysPageProps, 'hide'> {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in, or that user API keys are turned off for your app. */
  fallback?: ReactNode;
}

/** Everything `<UserProfileProfilePanel />` takes. */
export interface UserProfileProfilePanelProps {
  /**
   * The sections to render, in order, in place of the default ones: profile, email addresses, phone
   * numbers, connected accounts, enterprise accounts, Web3 wallets and the danger zone.
   */
  children?: ReactNode;
}

/** Everything `<UserProfileSecurityPanel />` takes. */
export interface UserProfileSecurityPanelProps {
  /**
   * The sections to render, in order, in place of the default ones: password, passkeys, two-step
   * verification and active devices.
   */
  children?: ReactNode;
}

/**
 * Everything `<UserProfile />` takes: your own pages and their order, where the open page is kept, the API keys
 * page's options, the OAuth scopes it asks for, and what shows while Clerk loads.
 */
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
   * Where the profile's pages live. With `routing='path'` it is the URL path the pages are nested
   * under, such as `/user` for `/user/security`. With `query` or `hash` it names the param that holds
   * the page. Two profiles on one page need different values.
   *
   * @default '/user'
   */
  path?: string;
  /**
   * Where the profile keeps the page that is open. `virtual` keeps it in memory, so the URL does
   * not change. `path` puts it in the URL's pathname, `query` and `hash` in a param of the
   * query string or the hash.
   *
   * @default 'virtual'
   */
  routing?: RoutingMode;
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in.
   */
  fallback?: ReactNode;
  /**
   * Options for the API keys page, which appears only when user API keys are turned on for your app.
   * `hide` removes the page, `perPage` sets how many keys each page of the table lists, and
   * `showDescription` adds an optional description field to the create form.
   */
  apiKeysProps?: APIKeysPageProps;
}
