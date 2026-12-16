import type { SignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { ReactNode } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { FlowDirection } from '../../components/flow';
import type { UseFormResult } from '../../components/form';
import type { SignInFactorOneModel } from './sign-in.model';
import type { SignInRoute } from './sign-in.routes';

/** A first factor factor-one draws, with its identity, what its screen shows and what its requests send. */
export type SignInMethod =
  | { id: string; strategy: 'password' }
  | { id: string; strategy: 'email_code'; emailAddressId: string; identifier: string }
  | { id: string; strategy: 'phone_code'; phoneNumberId: string; identifier: string };

export type SignInCodeMethod = Extract<SignInMethod, { strategy: 'email_code' | 'phone_code' }>;

export type SignInStatus = SignInNextStep['type'];

export type SignInResult = {
  startingMethod: SignInMethod | null;
  methods: readonly SignInMethod[];
  /** True when the sign-in needs a first factor and FAPI listed none. A listed factor with no screen yet keeps it false. */
  noMethods: boolean;
} & ({ status: 'complete'; sessionId: string } | { status: Exclude<SignInStatus, 'complete'> });

export type SignInNext =
  | { type: 'route'; route: SignInRoute }
  | { type: 'finish'; sessionId: string }
  | { type: 'stay' };

/** Sign-in's screens: start, then factor-one's card for its method, or the method list, help or no-methods screen. */
export type SignInScreen = 'start' | 'password' | 'code' | 'methods' | 'help' | 'noMethods';

/** The screens that open over factor-one's card. */
export type SignInOverlay = Extract<SignInScreen, 'methods' | 'help'>;

export type SignInIdentifierField = 'email' | 'username' | 'email-or-username';

export interface SignInScreenFlow {
  isPending: boolean;
  globalErrorMessage?: string;
  onSubmit: () => void;
  onNext: (result: SignInResult) => void;
}

/** What the flow gives factor-one's cards. A card shows Use another method or Get help only when it gets the callback. */
export interface SignInFactorOneFlow extends SignInScreenFlow {
  onEditIdentifier: () => void;
  onUseAnotherMethod?: () => void;
  onShowHelp?: () => void;
  /** The code method whose code the sign-in holds, or null while a send is out. */
  preparedMethodId: string | null;
  /** Sends a code for the method once any earlier send settles. Absent once the sign-in is complete. */
  sendCode?: (method: SignInCodeMethod) => Promise<void>;
}

/** Everything a factor-one card takes: the flow's callbacks and factor-one's part of the model. */
export interface SignInFactorOneScreen extends SignInFactorOneFlow {
  factorOne: SignInFactorOneModel;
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
}

export interface SignInFactorOneCodeValues {
  code: string;
}

export interface SignInFactorOneCodeViewProps {
  method: SignInCodeMethod;
  applicationName: string;
  form: UseFormResult<SignInFactorOneCodeValues>;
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
  methods: readonly SignInMethod[];
  onSelectMethod: (id: string) => void;
  onShowHelp: () => void;
  onBack: () => void;
}

export interface SignInFactorOneHelpViewProps {
  onEmailSupport: () => void;
  onBack: () => void;
}

export interface SignInViewProps {
  screen: SignInScreen;
  direction: FlowDirection;
  start: ReactNode;
  password: ReactNode;
  code: ReactNode;
  methods: SignInFactorOneMethodsViewProps;
  help: SignInFactorOneHelpViewProps;
  noMethods: SignInFactorOneHelpViewProps;
  applicationLogo?: ApplicationLogoProps;
  renderBranding: boolean;
}
