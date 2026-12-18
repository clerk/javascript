import type { SignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { OAuthStrategy, SignInProps as ClerkSignInProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { AuthProvider } from '../../blocks/auth';
import type { FlowDirection } from '../../components/flow';
import type { FieldFeedback, UseFormResult } from '../../components/form';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { SignInFactorOneModel, SignInFactorTwoModel, SignInResetPasswordModel } from './sign-in.model';
import type { SignInRoute } from './sign-in.routes';

/** A first factor factor-one draws, with its identity, what its screen shows and what its requests send. */
export type SignInMethod =
  | { id: string; strategy: 'password' }
  | { id: string; strategy: 'email_code'; emailAddressId: string; identifier: string }
  | { id: string; strategy: 'phone_code'; phoneNumberId: string; identifier: string };

export type SignInCodeMethod = Extract<SignInMethod, { strategy: 'email_code' | 'phone_code' }>;

/**
 * A code that lets the user set a new password. Only the lists for a forgotten or breached password open it, so it is
 * never a starting method or in a method list.
 */
export type SignInResetMethod =
  | { id: string; strategy: 'reset_password_email_code'; emailAddressId: string; identifier: string }
  | { id: string; strategy: 'reset_password_phone_code'; phoneNumberId: string; identifier: string };

/** The first factors whose card takes a code sent to an email address or a phone number. */
export type SignInFactorOneCodeMethod = SignInCodeMethod | SignInResetMethod;

/** A second factor factor-two or the new-device check draws, with its identity and what its requests send. */
export type SignInFactorTwoMethod =
  | { id: string; strategy: 'totp' }
  | { id: string; strategy: 'backup_code' }
  | SignInCodeMethod;

export type SignInStatus = SignInNextStep['type'];

export type SignInResult = {
  startingMethod: SignInMethod | null;
  methods: readonly SignInMethod[];
  /** True when the sign-in needs a first factor, and neither its factors nor the social providers leave one to offer. */
  noMethods: boolean;
  /** True when factor-one draws none of the factors FAPI listed, and opens on the list of the social providers instead. */
  opensOnProviders: boolean;
  /** The reset code the forgot-password list offers: the first one FAPI lists, as `ui`'s `useResetPasswordFactor` finds. */
  resetMethod: SignInResetMethod | null;
  /** True once a reset code is verified, so a second factor and the end of the sign-in say a password is being reset. */
  isResettingPassword: boolean;
  /**
   * The second factors factor-two or the new-device check draws, in legacy's list order, the one they open on, and
   * whether their cards say the sign-in comes from a new device.
   */
  factorTwo: {
    startingMethod: SignInFactorTwoMethod | null;
    methods: readonly SignInFactorTwoMethod[];
    showsNewDeviceNotice: boolean;
  };
} & ({ status: 'complete'; sessionId: string } | { status: Exclude<SignInStatus, 'complete'> });

/** A social provider the sign-in can start with. */
export type SignInProvider = AuthProvider & { id: OAuthStrategy };

/** The URL a finished sign-in lands on: after sign-in, or after sign-up when a provider's new account became a user. */
export type SignInLanding = 'afterSignIn' | 'afterSignUp';

/**
 * What a provider's return came to: a session to activate, a sign-up the browser is leaving for, or a sign-in whose
 * status places the visitor.
 */
export type SignInReturned =
  | { type: 'finish'; sessionId: string; landing: SignInLanding }
  | { type: 'leave' }
  | { type: 'place' };

export type SignInNext =
  | {
      type: 'route';
      route: Exclude<
        SignInRoute,
        'start' | 'ssoCallback' | 'taskChooseOrganization' | 'taskResetPassword' | 'taskSetupMfa'
      >;
      replace: boolean;
    }
  /** `afterReset` shows the reset success message before the session activates, as `ui`'s reset success screen does. */
  | { type: 'finish'; sessionId: string; afterReset: boolean }
  | { type: 'stay' };

/**
 * Sign-in's screens: start, then factor-one's card for its method, or the method list, help or no-methods screen, then
 * the same for factor-two and the new-device check, which share their screens, and the new password form. The reset
 * success message shows on the route the reset finished on. `loading` shows when a finished sign-in has no card to come
 * back to, and while a provider's return is settled.
 */
export type SignInScreen =
  | 'start'
  | 'password'
  | 'code'
  | 'methods'
  | 'forgotPassword'
  | 'passwordPwned'
  | 'passwordCompromised'
  | 'help'
  | 'noMethods'
  | 'factorTwoCode'
  | 'factorTwoBackupCode'
  | 'factorTwoMethods'
  | 'factorTwoHelp'
  | 'resetPassword'
  | 'resetPasswordSuccess'
  | 'taskChooseOrganization'
  | 'taskResetPassword'
  | 'taskSetupMfa'
  | 'loading';

/** The screens that open over a factor's card. */
export type SignInOverlay = 'methods' | 'help';

/** Factor-one's lists for a password the user cannot use: forgotten, found in a breach, or marked compromised. */
export type SignInPasswordOverlay = 'forgotPassword' | 'passwordPwned' | 'passwordCompromised';

/** Why FAPI refused a right password, which opens a list of the other ways in. */
export type SignInPasswordRejection = 'pwned' | 'compromised';

export type SignInPasswordOutcome =
  | { type: 'next'; result: SignInResult }
  | { type: 'rejected'; reason: SignInPasswordRejection };

export type SignInIdentifierField = 'email' | 'username' | 'email-or-username';

export interface SignInScreenFlow {
  isPending: boolean;
  globalErrorMessage?: string;
  onSubmit: () => void;
  onNext: (result: SignInResult) => void;
}

/** The provider buttons a screen draws. */
export interface SignInProvidersViewProps {
  providers: readonly AuthProvider[];
  /** The provider whose redirect is starting. */
  pendingProviderId?: string;
  isDisabled: boolean;
  onSelectProvider: (id: string) => void;
}

/** What the flow gives start: the screen's callbacks and the provider whose redirect is starting. */
export interface SignInStartFlow
  extends SignInScreenFlow, Pick<SignInProvidersViewProps, 'pendingProviderId' | 'onSelectProvider'> {}

/**
 * What the flow gives factor-one's cards. A card shows Use another method, Get help or Forgot password? only when it
 * gets the callback.
 */
export interface SignInFactorOneFlow extends SignInScreenFlow {
  onEditIdentifier: () => void;
  onUseAnotherMethod?: () => void;
  onShowHelp?: () => void;
  onForgotPassword?: () => void;
  onPasswordRejected: (reason: SignInPasswordRejection) => void;
  /** The code method whose code the sign-in holds, or null while a send is out. */
  preparedMethodId: string | null;
  /** Sends a code for the method once any earlier send settles. Absent once the sign-in is complete. */
  sendCode?: (method: SignInFactorOneCodeMethod) => Promise<void>;
}

/** Everything a factor-one card takes: the flow's callbacks and factor-one's part of the model. */
export interface SignInFactorOneScreen extends SignInFactorOneFlow {
  factorOne: SignInFactorOneModel;
  applicationName: string;
}

/**
 * What the flow gives factor-two's cards, on `factor-two` and on the new-device check. A card shows Use another method
 * only when it gets the callback.
 */
export interface SignInFactorTwoFlow extends SignInScreenFlow {
  onUseAnotherMethod?: () => void;
  /** Leaves the sign-in for start. */
  onExit: () => void;
  /** The code method whose second-factor code the sign-in holds, or null while a send is out. */
  preparedMethodId: string | null;
  /** Whether the card says the sign-in comes from a new device, as the sign-in said when the second factor started. */
  showsNewDeviceNotice: boolean;
  /** Sends a code for the method once any earlier send settles. Absent once the sign-in is complete. */
  sendCode?: (method: SignInCodeMethod) => Promise<void>;
}

/** Everything a factor-two card takes: the flow's callbacks and factor-two's part of the model. */
export interface SignInFactorTwoScreen extends SignInFactorTwoFlow {
  factorTwo: SignInFactorTwoModel;
  applicationName: string;
}

/** What the flow gives the new password form. */
export interface SignInResetPasswordFlow extends SignInScreenFlow {
  /** Leaves the sign-in for start. */
  onBack: () => void;
  /** Returns to the second factor a set new password waits on. */
  onContinue: () => void;
}

export interface SignInResetPasswordScreen extends SignInResetPasswordFlow {
  resetPassword: SignInResetPasswordModel;
}

export interface SignInResetPasswordValues {
  password: string;
  confirmPassword: string;
  signOutOfOtherSessions: boolean;
}

export interface SignInResetPasswordViewProps {
  identifier: string;
  form: UseFormResult<SignInResetPasswordValues>;
  isPending: boolean;
  /** Hides the checkbox, which then stays on, as `ui`'s does when the sign-in requires a new password. */
  isRequired: boolean;
  globalErrorMessage?: string;
  passwordFeedback?: FieldFeedback;
  onBack: () => void;
}

export interface SignInResetPasswordWaitingViewProps {
  isPending: boolean;
  globalErrorMessage?: string;
  onContinue: () => void;
  onBack: () => void;
}

export interface SignInStartValues {
  identifier: string;
}

export interface SignInFactorOnePasswordValues {
  password: string;
}

export interface SignInStartViewProps extends SignInProvidersViewProps {
  applicationName: string;
  identifierField: SignInIdentifierField;
  form: UseFormResult<SignInStartValues>;
  /** The form's own request is running. `isDisabled` covers a provider's redirect too. */
  isPending: boolean;
  globalErrorMessage?: string;
  onSignUp?: () => void;
  onJoinWaitlist?: () => void;
}

export interface SignInFactorOnePasswordViewProps {
  identifier: string;
  form: UseFormResult<SignInFactorOnePasswordValues>;
  isPending: boolean;
  globalErrorMessage?: string;
  onEditIdentifier: () => void;
  onUseAnotherMethod?: () => void;
  onShowHelp?: () => void;
  onForgotPassword?: () => void;
}

export interface SignInCodeValues {
  code: string;
}

export interface SignInFactorOneCodeViewProps {
  method: SignInFactorOneCodeMethod;
  applicationName: string;
  form: UseFormResult<SignInCodeValues>;
  isPending: boolean;
  canEditIdentifier: boolean;
  globalErrorMessage?: string;
  onResend: () => void;
  canResend: boolean;
  resendRemainingSeconds?: number;
  onEditIdentifier: () => void;
  onUseAnotherMethod?: () => void;
}

export interface SignInFactorOneMethodsViewProps extends SignInProvidersViewProps {
  /** `methods` for Use another method, or the list for a password the user cannot use. */
  list: 'methods' | SignInPasswordOverlay;
  methods: readonly SignInMethod[];
  /** Opens the reset code card. A list for a password leads with it when the sign-in has a reset code. */
  onResetPassword?: () => void;
  /** Why the list opened, above it. */
  globalErrorMessage?: string;
  onSelectMethod: (id: string) => void;
  onShowHelp: () => void;
  onBack?: () => void;
}

export interface SignInFactorOneHelpViewProps {
  onEmailSupport: () => void;
  onBack: () => void;
}

export interface SignInFactorTwoTotpViewProps {
  form: UseFormResult<SignInCodeValues>;
  /** Gives the card the reset copy. */
  isResettingPassword: boolean;
  isPending: boolean;
  /** Says the sign-in comes from a new device, above the form. */
  showsNewDeviceNotice: boolean;
  globalErrorMessage?: string;
  onUseAnotherMethod?: () => void;
  onExit: () => void;
}

export interface SignInFactorTwoCodeViewProps {
  method: SignInCodeMethod;
  applicationName: string;
  form: UseFormResult<SignInCodeValues>;
  isPending: boolean;
  canExit: boolean;
  /** Says the sign-in comes from a new device, above the form. */
  showsNewDeviceNotice: boolean;
  /** Gives the card the reset copy. */
  isResettingPassword: boolean;
  globalErrorMessage?: string;
  onResend: () => void;
  canResend: boolean;
  resendRemainingSeconds?: number;
  onUseAnotherMethod?: () => void;
  onExit: () => void;
}

export interface SignInFactorTwoBackupCodeViewProps {
  form: UseFormResult<SignInCodeValues>;
  /** Gives the card the reset copy. */
  isResettingPassword: boolean;
  isPending: boolean;
  globalErrorMessage?: string;
  onUseAnotherMethod?: () => void;
}

export interface SignInFactorTwoMethodsViewProps {
  methods: readonly SignInFactorTwoMethod[];
  onSelectMethod: (id: string) => void;
  onShowHelp: () => void;
  onBack: () => void;
}

export interface SignInViewProps {
  screen: SignInScreen;
  direction: FlowDirection;
  start: ReactNode;
  password: ReactNode;
  code: ReactNode;
  methods: SignInFactorOneMethodsViewProps;
  forgotPassword: SignInFactorOneMethodsViewProps;
  passwordPwned: SignInFactorOneMethodsViewProps;
  passwordCompromised: SignInFactorOneMethodsViewProps;
  help: SignInFactorOneHelpViewProps;
  noMethods: SignInFactorOneHelpViewProps;
  factorTwoCode: ReactNode;
  factorTwoBackupCode: ReactNode;
  factorTwoMethods: SignInFactorTwoMethodsViewProps;
  // Factor-two's help is drawn by factor-one's view and typed with its props, where `docs/features.md` keeps a screen's
  // view in the screen's folder. The card is the same for both factors, Email support and Back.
  factorTwoHelp: SignInFactorOneHelpViewProps;
  resetPassword: ReactNode;
  taskChooseOrganization: ReactNode;
  taskResetPassword: ReactNode;
  taskSetupMfa: ReactNode;
  applicationLogo?: ApplicationLogoProps;
  renderBranding: boolean;
}

export interface SignInProps {
  /**
   * Full URL or path to navigate to after the user signs in. Takes precedence over every other redirect
   * setting, including `redirect_url` in the page URL, except a `sign_in_force_redirect_url` query parameter.
   */
  forceRedirectUrl?: ClerkSignInProps['forceRedirectUrl'];
  /**
   * Full URL or path to navigate to after the user signs in, when no other redirect setting or
   * `redirect_url` in the page URL applies.
   *
   * @default '/'
   */
  fallbackRedirectUrl?: ClerkSignInProps['fallbackRedirectUrl'];
  /**
   * Full URL or path to navigate to when the sign-in turns into a sign-up, such as a social sign-in with no
   * account yet. Takes precedence over every other sign-up redirect setting, except a
   * `sign_up_force_redirect_url` query parameter in the page URL.
   */
  signUpForceRedirectUrl?: ClerkSignInProps['signUpForceRedirectUrl'];
  /**
   * Full URL or path to navigate to when the sign-in turns into a sign-up and no other redirect setting
   * applies.
   *
   * @default '/'
   */
  signUpFallbackRedirectUrl?: ClerkSignInProps['signUpFallbackRedirectUrl'];
  /**
   * Full URL or path of your sign-up page. The **Sign up** link goes there, and so does a new user whose
   * social sign-in still needs something from them. Defaults to the `signUpUrl` you pass to Clerk, then to
   * the one set in your app's settings in the Clerk Dashboard.
   */
  signUpUrl?: ClerkSignInProps['signUpUrl'];
  /**
   * Full URL or path of your waitlist page. When sign-ups are limited to a waitlist, the **Join
   * waitlist** link goes there. Defaults to the `waitlistUrl` you pass to Clerk, then to the one set in your
   * app's settings in the Clerk Dashboard.
   */
  waitlistUrl?: ClerkSignInProps['waitlistUrl'];
  /**
   * The value of the OpenID Connect (OIDC) [`prompt` parameter](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)
   * to send when the user signs in with a social connection, such as `'login'` or `'consent'`.
   */
  oidcPrompt?: ClerkSignInProps['oidcPrompt'];
  /**
   * When set to `false`, a social sign-in with no account shows an error instead of creating one.
   *
   * @default true
   */
  transferable?: ClerkSignInProps['transferable'];
  /**
   * Data saved to the new user's `unsafeMetadata` when a social sign-in creates their account. The user can
   * change it later, so don't trust it for anything sensitive.
   */
  unsafeMetadata?: ClerkSignInProps['unsafeMetadata'];
  /**
   * How the sign-in keeps track of the open screen. `virtual` keeps it in memory, so the URL doesn't
   * change. `path` puts it in the URL's pathname, under `path`.
   *
   * @default 'virtual'
   */
  routing?: Extract<RoutingMode, 'virtual' | 'path'>;
  /**
   * The URL path the sign-in's screens sit under when `routing` is `'path'`, such as `/sign-in` for
   * `/sign-in/factor-one`.
   *
   * @default '/sign-in'
   */
  path?: string;
  /** Rendered while Clerk loads. */
  fallback?: ReactNode;
}
