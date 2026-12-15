import type { SignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { ReactNode } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { FlowDirection } from '../../components/flow';
import type { UseFormResult } from '../../components/form';
import type { SignInFactorOneModel, SignInFactorTwoModel } from './sign-in.model';
import type { SignInRoute } from './sign-in.routes';

/**
 * A first factor factor-one draws, with its identity, what its screen shows and what its requests send. A reset code
 * opens from the forgot-password list and is never in a method list.
 */
export type SignInMethod =
  | { id: string; strategy: 'password' }
  | { id: string; strategy: 'email_code'; emailAddressId: string; identifier: string }
  | { id: string; strategy: 'phone_code'; phoneNumberId: string; identifier: string }
  | { id: string; strategy: 'reset_password_email_code'; emailAddressId: string; identifier: string }
  | { id: string; strategy: 'reset_password_phone_code'; phoneNumberId: string; identifier: string };

export type SignInCodeMethod = Extract<SignInMethod, { strategy: 'email_code' | 'phone_code' }>;

/** A code that lets the user set a new password. */
export type SignInResetMethod = Extract<
  SignInMethod,
  { strategy: 'reset_password_email_code' | 'reset_password_phone_code' }
>;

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
  /** True when the sign-in needs a first factor and FAPI listed none. A listed factor with no screen yet keeps it false. */
  noMethods: boolean;
  /** The reset code the forgot-password list offers: the first one FAPI lists, as `ui`'s `useResetPasswordFactor` finds. */
  resetMethod: SignInResetMethod | null;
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

export type SignInNext =
  | { type: 'route'; route: Exclude<SignInRoute, 'start'> }
  | { type: 'finish'; sessionId: string }
  | { type: 'stay' };

/**
 * Sign-in's screens: start, then factor-one's card for its method, or the method list, help or no-methods screen, then
 * the same for factor-two and the new-device check, which share their screens. `loading` shows when a finished sign-in
 * has no card to come back to.
 */
export type SignInScreen =
  | 'start'
  | 'password'
  | 'code'
  | 'methods'
  | 'forgotPassword'
  | 'help'
  | 'noMethods'
  | 'factorTwoCode'
  | 'factorTwoBackupCode'
  | 'factorTwoMethods'
  | 'factorTwoHelp'
  | 'loading';

/** The screens that open over a factor's card. */
export type SignInOverlay = 'methods' | 'help';

/** Factor-one's lists for a password the user cannot use. */
export type SignInPasswordOverlay = 'forgotPassword';

export type SignInIdentifierField = 'email' | 'username' | 'email-or-username';

export interface SignInScreenFlow {
  isPending: boolean;
  globalErrorMessage?: string;
  onSubmit: () => void;
  onNext: (result: SignInResult) => void;
}

/**
 * What the flow gives factor-one's cards. A card shows Use another method, Get help or Forgot password? only when it
 * gets the callback.
 */
export interface SignInFactorOneFlow extends SignInScreenFlow {
  onEditIdentifier: () => void;
  onUseAnotherMethod?: () => void;
  onShowHelp?: () => void;
  onForgotPassword?: () => void;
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

export interface SignInStartValues {
  identifier: string;
}

export interface SignInFactorOnePasswordValues {
  password: string;
}

export interface SignInStartViewProps {
  applicationName: string;
  identifierField: SignInIdentifierField;
  form: UseFormResult<SignInStartValues>;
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

export interface SignInFactorOneMethodsViewProps {
  /** `methods` for Use another method, or the list for a password the user cannot use. */
  list: 'methods' | SignInPasswordOverlay;
  methods: readonly SignInMethod[];
  /** Opens the reset code card. A list for a password leads with it when the sign-in has a reset code. */
  onResetPassword?: () => void;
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
  globalErrorMessage?: string;
  onResend: () => void;
  canResend: boolean;
  resendRemainingSeconds?: number;
  onUseAnotherMethod?: () => void;
  onExit: () => void;
}

export interface SignInFactorTwoBackupCodeViewProps {
  form: UseFormResult<SignInCodeValues>;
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
  help: SignInFactorOneHelpViewProps;
  noMethods: SignInFactorOneHelpViewProps;
  factorTwoCode: ReactNode;
  factorTwoBackupCode: ReactNode;
  factorTwoMethods: SignInFactorTwoMethodsViewProps;
  // Factor-two's help is drawn by factor-one's view and typed with its props, where `docs/features.md` keeps a screen's
  // view in the screen's folder. The card is the same for both factors, Email support and Back.
  factorTwoHelp: SignInFactorOneHelpViewProps;
  applicationLogo?: ApplicationLogoProps;
  renderBranding: boolean;
}
