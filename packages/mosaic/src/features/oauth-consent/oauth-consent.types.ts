import type { OAuthConsentScope } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { CardElevationProps } from '../../components/card';
import type { SelectItem } from '../../components/select';
import type { ErrorDescription, MosaicMessages } from '../../localization';
import type { KnownOAuthClient } from './known-clients';

export type OAuthConsentMessages = MosaicMessages['oauthConsent'];

export type OAuthConsentScopeRecord = Pick<OAuthConsentScope, 'scope' | 'description'>;

export interface OAuthConsentOrganization extends SelectItem {
  imageUrl?: string;
}

export type OAuthConsentClientIdentity =
  | { registration: 'dynamic' }
  | { registration: 'metadata_document'; metadataHost: string };

export interface OAuthConsentAccount {
  sessionId: string;
  name: string;
  identifier: string;
  imageUrl?: string;
}

export interface OAuthConsentCallbacks {
  onSwitchAccount?: (sessionId: string) => Promise<unknown>;
  onAddAccount?: () => void;
}

export interface OAuthConsentData {
  oauthApplicationName: string;
  clientIdentity: OAuthConsentClientIdentity | null;
  scopes: OAuthConsentScopeRecord[];
  hasOfflineAccess: boolean;
  applicationName: string;
  applicationLogomarkUrl?: string;
  applicationLogoUrl?: string;
  oauthApplicationLogoUrl?: string;
  knownClient?: KnownOAuthClient;
  identifier: string;
  accountName: string;
  accountImageUrl?: string;
  otherAccounts: OAuthConsentAccount[];
  redirectUrl: string;
  redirectDomain: string;
  actionUrl: string;
  forwardedParams: [string, string][];
  renderBranding: boolean;
  organizations: OAuthConsentOrganization[];
  defaultOrganizationId: string | null;
  maxOrganizations: number;
}

export type OAuthConsentReadyModel = OAuthConsentData & OAuthConsentCallbacks & { status: 'ready' };

export type OAuthConsentModel =
  | { status: 'loading' }
  | { status: 'fetching'; renderBranding: boolean }
  | { status: 'hidden' }
  | { status: 'error'; error: ErrorDescription }
  | OAuthConsentReadyModel;

export interface OAuthConsentScopeItem {
  scope: string;
  label: string;
  description?: string;
  required?: boolean;
}

export interface OAuthConsentScopeSelection {
  checked: readonly string[];
  onCheckedChange: (scope: string, checked: boolean) => void;
}

export type OAuthConsentOrganizationAccess = 'all' | 'selected';

interface OAuthConsentSingleOrganizationSelection {
  multiple?: false;
  organizationId: string | null;
  onOrganizationIdChange: (organizationId: string) => void;
}

interface OAuthConsentMultipleOrganizationSelection {
  multiple: true;
  organizationIds: readonly string[];
  onOrganizationIdsChange: (organizationIds: string[]) => void;
}

export type OAuthConsentOrganizationSelection =
  | OAuthConsentSingleOrganizationSelection
  | (OAuthConsentMultipleOrganizationSelection & { limit?: number; access?: never; onAccessChange?: never })
  | (OAuthConsentMultipleOrganizationSelection & {
      access: OAuthConsentOrganizationAccess;
      onAccessChange: (access: OAuthConsentOrganizationAccess) => void;
      limit?: never;
    });

export interface OAuthConsentAccountSwitch {
  isSwitching: boolean;
  errorMessage?: string;
  onSwitchAccount?: (sessionId: string) => void;
}

export interface OAuthConsentViewProps {
  messages: OAuthConsentMessages;
  oauthApplicationName: string;
  clientIdentity: OAuthConsentClientIdentity | null;
  oauthApplicationLogoUrl?: string;
  knownClient?: KnownOAuthClient;
  identifier: string;
  accountName: string;
  accountImageUrl?: string;
  otherAccounts: OAuthConsentAccount[];
  isSwitchingAccount: boolean;
  switchAccountError?: string;
  onSwitchAccount?: (sessionId: string) => void;
  onAddAccount?: () => void;
  applicationName: string;
  applicationLogomarkUrl?: string;
  applicationLogoUrl?: string;
  scopes: OAuthConsentScopeItem[];
  scopeSelection: OAuthConsentScopeSelection;
  scope: string;
  hasOfflineAccess: boolean;
  organizations: OAuthConsentOrganization[];
  organizationSelection: OAuthConsentOrganizationSelection;
  redirectUrl: string;
  redirectDomain: string;
  isRedirectUrlOpen: boolean;
  onRedirectUrlOpenChange: (open: boolean) => void;
  pendingAction?: 'allow' | 'deny';
  onAllow: () => void;
  onDeny: () => void;
  actionUrl: string;
  formId: string;
  forwardedParams: [string, string][];
}

export interface OAuthConsentProps extends CardElevationProps {
  /**
   * The ID of the OAuth application asking for access. Defaults to the `client_id` parameter in the
   * page URL.
   */
  oauthClientId?: string;
  /**
   * The scopes the OAuth application asks for, separated by spaces. Defaults to the `scope` parameter
   * in the page URL.
   */
  scope?: string;
  /**
   * The redirect URI of the OAuth request, used to look up the request and shown to the user on the
   * consent screen. Defaults to the `redirect_uri` parameter in the page URL. It doesn't change where
   * the user goes: after they answer, Clerk redirects them to the `redirect_uri` in the page URL.
   */
  redirectUrl?: string;
  /** Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in. */
  fallback?: ReactNode;
}
