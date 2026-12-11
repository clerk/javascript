import type { OAuthDeviceVerificationInfo } from '@clerk/shared/types';
import type { FormEvent, ReactNode } from 'react';

import type { CardElevationProps } from '../../components/card';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { MosaicMessages } from '../../localization';
import type { OAuthConsentOrganization, OAuthConsentScopeRecord } from '../oauth-consent/oauth-consent.types';

export type OAuthDeviceVerificationMessages = MosaicMessages['oauthDeviceVerification'];

export type OAuthDeviceRequest = Pick<OAuthDeviceVerificationInfo, 'status' | 'oauthApplicationName'> & {
  oauthApplicationLogoUrl?: string;
  scopes: OAuthConsentScopeRecord[];
  organizations: OAuthConsentOrganization[];
  defaultOrganizationId: string | null;
};

export interface OAuthDeviceVerificationData {
  initialUserCode: string;
  identifier: string;
  applicationName: string;
  applicationLogo?: ApplicationLogoProps;
  applicationLogomarkUrl?: string;
  applicationLogoUrl?: string;
  renderBranding: boolean;
}

export interface OAuthDeviceVerificationCallbacks {
  lookup: (userCode: string) => Promise<OAuthDeviceRequest>;
  approve: (userCode: string, organizationId: string | null) => Promise<void>;
  deny: (userCode: string) => Promise<void>;
}

export type OAuthDeviceVerificationReadyModel = OAuthDeviceVerificationData &
  OAuthDeviceVerificationCallbacks & { status: 'ready' };

export type OAuthDeviceVerificationModel =
  | { status: 'loading' }
  | { status: 'hidden' }
  | OAuthDeviceVerificationReadyModel;

export type OAuthDeviceVerificationOutcome =
  | 'approved'
  | 'alreadyApproved'
  | 'denied'
  | 'alreadyDenied'
  | 'consumed'
  | 'alreadyDecided'
  | 'expired'
  | 'rateLimited'
  | 'error';

export type OAuthDeviceVerificationStep = 'entry' | 'confirmation' | OAuthDeviceVerificationOutcome;

export type OAuthDeviceVerificationCodeError = 'invalid' | 'unknown';

export interface OAuthDeviceVerificationEntry {
  formId: string;
  userCode: string;
  errorMessage?: string;
  isPending: boolean;
  onUserCodeChange: (userCode: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export interface OAuthDeviceVerificationScopeItem {
  scope: string;
  label: string;
}

export interface OAuthDeviceVerificationConfirmation {
  oauthApplicationName: string;
  oauthApplicationLogoUrl?: string;
  scopes: OAuthDeviceVerificationScopeItem[];
  hasOfflineAccess: boolean;
  organizations: OAuthConsentOrganization[];
  organizationId: string | null;
  onOrganizationIdChange: (organizationId: string) => void;
  pendingDecision?: 'approve' | 'deny';
  onApprove: () => void;
  onDeny: () => void;
}

export interface OAuthDeviceVerificationViewProps {
  messages: OAuthDeviceVerificationMessages;
  step: OAuthDeviceVerificationStep;
  identifier: string;
  applicationName: string;
  applicationLogo?: ApplicationLogoProps;
  applicationLogomarkUrl?: string;
  applicationLogoUrl?: string;
  renderBranding: boolean;
  entry: OAuthDeviceVerificationEntry;
  confirmation?: OAuthDeviceVerificationConfirmation;
  onReset?: () => void;
}

/** Everything `<OAuthDeviceVerification />` takes. */
export interface OAuthDeviceVerificationProps extends CardElevationProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in. */
  fallback?: ReactNode;
}
