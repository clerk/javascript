import type { SignUpNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { SignUpInitialValues, SignUpProps as ClerkSignUpProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { AuthActionBlockedDetails, AuthEmailLinkStatusValue, AuthProvider } from '../../blocks/auth';
import type { CardElevationProps } from '../../components/card';
import type { FieldFeedback, UseFormResult } from '../../components/form';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { AuthFlowSubmitEvent, AuthFlowValues } from '../auth-flow/auth-flow.types';
import type {
  SignUpCreateResult,
  SignUpEmailLinkModel,
  SignUpProtectModel,
  SignUpVerificationModel,
} from './sign-up.model';
import type { SignUpScreenRoute } from './sign-up.routes';

export type SignUpFieldName = 'firstName' | 'lastName' | 'username' | 'emailAddress' | 'phoneNumber' | 'password';

export type SignUpFields = Partial<Record<SignUpFieldName, { required: boolean; disabled?: boolean }>>;

export interface SignUpLegalConsent {
  termsUrl?: string;
  privacyPolicyUrl?: string;
}

export interface SignUpDetails {
  purpose?: 'start' | 'continue';
  fields: SignUpFields;
  nextField?: 'emailAddress' | 'phoneNumber';
  legalConsent?: SignUpLegalConsent;
}

export interface SignUpCode {
  purpose: 'verify-email' | 'verify-phone';
  identifier: string;
  provider?: string;
}

export type SignUpValues = AuthFlowValues;

export type SignUpSubmitEvent = AuthFlowSubmitEvent;

export type SignUpScreen =
  | SignUpScreenRoute
  | 'startOver'
  | 'actionBlocked'
  | 'restricted'
  | 'waitlist'
  | 'alternativePhone'
  | 'emailLinkStatus'
  | 'loading';

export interface SignUpDetailsScreen {
  step: SignUpDetails;
  socialProviders: readonly AuthProvider[];
  pendingProviderId?: string;
  onSelectProvider: (id: string) => void;
  form: UseFormResult<SignUpValues>;
  onSubmit: (event: SignUpSubmitEvent) => void;
  isPending: boolean;
  isDisabled: boolean;
  globalErrorMessage?: string;
  passwordFeedback?: FieldFeedback;
  onSwitchField?: () => void;
  onSignIn?: () => void;
}

export interface SignUpVerifyScreen {
  verification: SignUpVerificationModel;
  onNext: (step: SignUpNextStep) => void;
  isPending: boolean;
  globalErrorMessage?: string;
  onEditIdentifier: () => void;
  onCancel?: () => void;
}

export interface SignUpStartOverScreen {
  isPending: boolean;
  globalErrorMessage?: string;
  onStartOver: () => void;
}

export interface SignUpRestrictedScreen {
  globalErrorMessage?: string;
  onEmailSupport?: () => void;
  onJoinWaitlist?: () => void;
  onSignIn?: () => void;
}

export interface SignUpAlternativePhoneScreen {
  channel: AuthProvider;
  legalConsent?: SignUpLegalConsent;
  form: UseFormResult<SignUpValues>;
  onSubmit: (event: SignUpSubmitEvent) => void;
  isPending: boolean;
  isDisabled: boolean;
  globalErrorMessage?: string;
  onCancel?: () => void;
}

export interface SignUpEmailLinkScreen {
  link: SignUpEmailLinkModel;
  onNext: (result: SignUpCreateResult) => void;
  isPending: boolean;
  globalErrorMessage?: string;
  onEditIdentifier: () => void;
}

export interface SignUpEmailLinkStatusScreen {
  status: AuthEmailLinkStatusValue;
  globalErrorMessage?: string;
}

export interface SignUpEnterpriseConnectionsScreen {
  options: readonly AuthProvider[];
  pendingConnectionId?: string;
  globalErrorMessage?: string;
  onSelectConnection: (id: string) => void;
  onCancel?: () => void;
}

export interface SignUpWalletsScreen {
  options: readonly AuthProvider[];
  loading?: boolean;
  pendingWalletId?: string;
  isDisabled: boolean;
  globalErrorMessage?: string;
  onSelectWallet: (id: string) => void;
  onBack: () => void;
}

export interface SignUpProtectScreen {
  protect: SignUpProtectModel;
  expiredReloads: { current: number };
  onNext: (result: SignUpCreateResult) => void;
  isPending: boolean;
  globalErrorMessage?: string;
}

export interface SignUpViewProps {
  screen: SignUpScreen;
  applicationName: string;
  /** The application's logo, from `applicationLogo(displayConfig)`. */
  applicationLogo?: ApplicationLogoProps;
  renderBranding?: boolean;
  start: SignUpDetailsScreen;
  continue: SignUpDetailsScreen;
  verifyEmail: ReactNode;
  verifyPhone: ReactNode;
  restricted: SignUpRestrictedScreen;
  actionBlocked?: AuthActionBlockedDetails;
  startOver: SignUpStartOverScreen;
  alternativePhone?: SignUpAlternativePhoneScreen;
  emailLinkStatus?: SignUpEmailLinkStatusScreen;
  enterpriseConnections?: SignUpEnterpriseConnectionsScreen;
  wallets?: SignUpWalletsScreen;
  protectCheck: ReactNode;
  taskChooseOrganization?: ReactNode;
}

export interface SignUpOptions extends CardElevationProps {
  /**
   * Full URL or path to navigate to after the user signs up. Takes precedence over every other redirect
   * setting, including `redirect_url` in the page URL, except a `sign_up_force_redirect_url` query parameter.
   */
  forceRedirectUrl?: ClerkSignUpProps['forceRedirectUrl'];
  /**
   * Full URL or path to navigate to after the user signs up, when no other redirect setting or
   * `redirect_url` in the page URL applies.
   *
   * @default '/'
   */
  fallbackRedirectUrl?: ClerkSignUpProps['fallbackRedirectUrl'];
  /**
   * Full URL or path to navigate to when the sign-up turns into a sign-in, such as a social sign-up for an
   * account that already exists. Takes precedence over every other sign-in redirect setting, except a
   * `sign_in_force_redirect_url` query parameter in the page URL.
   */
  signInForceRedirectUrl?: ClerkSignUpProps['signInForceRedirectUrl'];
  /**
   * Full URL or path to navigate to when the sign-up turns into a sign-in and no other redirect setting
   * applies.
   *
   * @default '/'
   */
  signInFallbackRedirectUrl?: ClerkSignUpProps['signInFallbackRedirectUrl'];
  /**
   * Full URL or path of your sign-in page. The **Sign in** link goes there, and so does a user who has a
   * task to finish after signing in. Defaults to the `signInUrl` you pass to Clerk, then to the one set in
   * your app's settings in the Clerk Dashboard.
   */
  signInUrl?: ClerkSignUpProps['signInUrl'];
  /**
   * Full URL or path of your waitlist page. When sign-ups are limited to a waitlist, the **Join
   * waitlist** link goes there. Defaults to the `waitlistUrl` you pass to Clerk, then to the one set in your
   * app's settings in the Clerk Dashboard.
   */
  waitlistUrl?: ClerkSignUpProps['waitlistUrl'];
  /**
   * The value of the OpenID Connect (OIDC) [`prompt` parameter](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)
   * to send when the user signs up with a social or enterprise connection, such as `'login'` or
   * `'consent'`.
   */
  oidcPrompt?: ClerkSignUpProps['oidcPrompt'];
  /**
   * How the sign-up keeps track of the open screen. `virtual` keeps it in memory, so the URL doesn't
   * change. `path` puts it in the URL's pathname, under `path`.
   *
   * @default 'virtual'
   */
  routing?: Extract<RoutingMode, 'virtual' | 'path'>;
  /**
   * The path of the page the sign-up is on, such as `/sign-up`. Its steps are added after it, as in
   * `/sign-up/verify-email-address`, so this tells Clerk which part of the URL is yours and which part
   * is the step. Required with path routing. The other routing modes don't use it.
   */
  path?: string;
  /**
   * A name that tells this component apart from others on the page. You only need it when the page also
   * has another Clerk component with its own pages or steps, such as `<UserProfile />` or
   * `<OrganizationProfile />`. Only one of them can be without a key, and no two can share one.
   *
   * The same goes for virtual routing. The URL doesn't show the open step there, but some actions leave
   * your app and come back, such as signing up with a social account. The key makes sure the user comes
   * back to the right component.
   *
   * Path routing doesn't use it.
   */
  routingKey?: string;
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
  /**
   * Fills in the form's fields when it opens. A value in the URL's query, such as `email_address`, wins over these,
   * and a field the sign-up in progress already has keeps its own value.
   */
  initialValues?: SignUpInitialValues;
  /**
   * Data saved to the new user's `unsafeMetadata` when they sign up. The user can change it later, so
   * don't trust it for anything sensitive.
   */
  unsafeMetadata?: SignUpUnsafeMetadata;
  /**
   * When set to `true`, shows the fields your app's settings in the Clerk Dashboard mark as optional,
   * each labeled **Optional**. Otherwise only required fields show, plus the email or phone field when
   * the user can sign up with either.
   *
   * @default false
   */
  showOptionalFields?: boolean;
}

export type SignUpProps = SignUpOptions & ({ routing?: 'virtual' } | { routing: 'path'; path: string });
