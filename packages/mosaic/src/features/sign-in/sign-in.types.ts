import type { SignInNextStep } from '@clerk/shared/internal/clerk-js/nextStep';
import type { ReactNode } from 'react';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { UseFormResult } from '../../components/form';
import type { SignInRoute } from './sign-in.routes';

/** A first factor factor-one draws, with what its screen shows and its requests send. */
export type SignInMethod =
  | { strategy: 'password' }
  | { strategy: 'email_code'; emailAddressId: string; identifier: string }
  | { strategy: 'phone_code'; phoneNumberId: string; identifier: string };

export type SignInCodeMethod = Extract<SignInMethod, { strategy: 'email_code' | 'phone_code' }>;

export type SignInStatus = SignInNextStep['type'];

export type SignInResult = { startingMethod: SignInMethod | null } & (
  | { status: 'complete'; sessionId: string }
  | { status: Exclude<SignInStatus, 'complete'> }
);

export type SignInNext =
  | { type: 'route'; route: SignInRoute }
  | { type: 'finish'; sessionId: string }
  | { type: 'stay' };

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
}

export interface SignInViewProps {
  screen: SignInRoute;
  start: ReactNode;
  factorOne: ReactNode;
  applicationLogo?: ApplicationLogoProps;
  renderBranding: boolean;
}
