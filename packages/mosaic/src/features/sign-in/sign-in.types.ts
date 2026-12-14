import type { SignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { ReactNode } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { FlowDirection } from '../../components/flow';
import type { UseFormResult } from '../../components/form';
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

export type SignInScreen =
  | 'start'
  | 'factorOnePassword'
  | 'factorOneCode'
  | 'factorOneMethods'
  | 'factorOneHelp'
  | 'factorOneNoMethods';

export type SignInIdentifierField = 'email' | 'username' | 'email-or-username';

export interface SignInScreenFlow {
  isPending: boolean;
  globalErrorMessage?: string;
  onSubmit: () => void;
  onNext: (result: SignInResult) => void;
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
  canUseAnotherMethod: boolean;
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
  direction?: FlowDirection;
  start?: ReactNode;
  factorOnePassword?: ReactNode;
  factorOneCode?: ReactNode;
  factorOneMethods?: ReactNode;
  factorOneHelp?: ReactNode;
  factorOneNoMethods?: ReactNode;
  applicationLogo?: ApplicationLogoProps;
  renderBranding: boolean;
}
